/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import http from "http";
import express from "express";
import { GoogleGenAI, LiveServerMessage, Modality, Type } from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";
import multer from "multer";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import { RIDIALART_DOCTRINE_PROMPT } from "./src/data/ridialartDoctrine.ts";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

let cachedFfmpegPaths: { ffmpegPath: string | null; ffprobePath: string | null } | null = null;

async function getConfiguredFfmpeg() {
  const fs = (await import('fs')).default;
  const ffmpeg = (await import('fluent-ffmpeg')).default;

  if (!cachedFfmpegPaths) {
    let resolvedFfmpeg: string | null = null;
    let resolvedFfprobe: string | null = null;

    const candidatesFfmpeg: Array<() => Promise<string | null>> = [
      async () => (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH) ? process.env.FFMPEG_PATH : null),
      async () => {
        try {
          const p = require('ffmpeg-static') as string | null;
          return typeof p === 'string' && fs.existsSync(p) ? p : null;
        } catch {
          return null;
        }
      },
      async () => (fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : null),
      async () => (fs.existsSync('/usr/local/bin/ffmpeg') ? '/usr/local/bin/ffmpeg' : null),
    ];

    for (const getCandidate of candidatesFfmpeg) {
      const found = await getCandidate();
      if (found) {
        resolvedFfmpeg = found;
        break;
      }
    }

    const candidatesFfprobe: Array<() => Promise<string | null>> = [
      async () => (process.env.FFPROBE_PATH && fs.existsSync(process.env.FFPROBE_PATH) ? process.env.FFPROBE_PATH : null),
      async () => {
        try {
          const mod = require('ffprobe-static') as { path?: string } | undefined;
          const p = mod?.path ?? null;
          return typeof p === 'string' && fs.existsSync(p) ? p : null;
        } catch {
          return null;
        }
      },
      async () => (fs.existsSync('/usr/bin/ffprobe') ? '/usr/bin/ffprobe' : null),
      async () => (fs.existsSync('/usr/local/bin/ffprobe') ? '/usr/local/bin/ffprobe' : null),
    ];

    for (const getCandidate of candidatesFfprobe) {
      const found = await getCandidate();
      if (found) {
        resolvedFfprobe = found;
        break;
      }
    }

    cachedFfmpegPaths = { ffmpegPath: resolvedFfmpeg, ffprobePath: resolvedFfprobe };
    console.log('[VoxArt FFmpeg] Configured binaries:', cachedFfmpegPaths);
  }

  if (cachedFfmpegPaths.ffmpegPath) {
    try {
      fs.chmodSync(cachedFfmpegPaths.ffmpegPath, 0o755);
    } catch {
      // Ignore chmod error on read-only FS
    }
    ffmpeg.setFfmpegPath(cachedFfmpegPaths.ffmpegPath);
  }
  if (cachedFfmpegPaths.ffprobePath) {
    try {
      fs.chmodSync(cachedFfmpegPaths.ffprobePath, 0o755);
    } catch {
      // Ignore chmod error on read-only FS
    }
    ffmpeg.setFfprobePath(cachedFfmpegPaths.ffprobePath);
  }

  return ffmpeg;
}

function hasFfmpegBinary(): boolean {
  return Boolean(cachedFfmpegPaths?.ffmpegPath);
}

function hasFfprobeBinary(): boolean {
  return Boolean(cachedFfmpegPaths?.ffprobePath);
}

function isValidGeminiKey(key?: string | null): boolean {
  if (!key || typeof key !== 'string') return false;
  const trimmed = key.trim();
  if (
    trimmed.length < 10 ||
    trimmed === "MY_GEMINI_API_KEY" ||
    trimmed === "YOUR_GEMINI_API_KEY" ||
    trimmed.includes("dummy") ||
    trimmed.includes("your_api_key")
  ) {
    return false;
  }
  return true;
}

function extractEffectiveApiKey(req?: express.Request): string | null {
  if (req) {
    const authHeader = req.headers.authorization;
    let keyFromHeader = '';
    if (authHeader) {
      if (authHeader.startsWith('Bearer ')) {
        keyFromHeader = authHeader.slice(7).trim();
      } else {
        keyFromHeader = authHeader.trim();
      }
      keyFromHeader = keyFromHeader.replace(/^["']|["']$/g, '').trim();
    }
    const xApiKey = typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'].replace(/^["']|["']$/g, '').trim() : '';
    const headerApiKey = typeof req.headers['apiKey'] === 'string' ? (req.headers['apiKey'] as string).replace(/^["']|["']$/g, '').trim() : '';
    const bodyKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.replace(/^["']|["']$/g, '').trim() : '';
    const queryKey = typeof req.query?.apiKey === 'string' ? (req.query.apiKey as string).replace(/^["']|["']$/g, '').trim() : '';

    const candidates = [keyFromHeader, xApiKey, headerApiKey, bodyKey, queryKey];
    for (const candidate of candidates) {
      if (candidate && isValidGeminiKey(candidate)) {
        return candidate;
      }
    }
  }

  if (process.env.GEMINI_API_KEY && isValidGeminiKey(process.env.GEMINI_API_KEY)) {
    return process.env.GEMINI_API_KEY.trim();
  }
  if (process.env.API_KEY && isValidGeminiKey(process.env.API_KEY)) {
    return process.env.API_KEY.trim();
  }
  return null;
}

const serverAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || process.env.API_KEY || "",
  apiVersion: "v1beta",
  httpOptions: {
    apiVersion: "v1beta",
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
});

function getEffectiveAi(effectiveKey: string | null): GoogleGenAI {
  if (effectiveKey && isValidGeminiKey(effectiveKey)) {
    return new GoogleGenAI({
      apiKey: effectiveKey,
      apiVersion: "v1beta",
      httpOptions: {
        apiVersion: "v1beta",
        headers: { 'User-Agent': 'aistudio-build' }
      }
    });
  }
  return serverAi;
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;

  app.use(express.json({ limit: "25mb" }));

  // Auth health check & configuration status
  app.get("/api/auth/status", (req, res) => {
    const effectiveKey = extractEffectiveApiKey(req);
    const serverKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
    const hasServerEnvKey = !!(serverKey && isValidGeminiKey(serverKey));
    res.json({
      hasKey: !!effectiveKey,
      hasServerEnvKey,
      source: effectiveKey ? (effectiveKey === serverKey ? 'server_env' : 'client_request') : 'none'
    });
  });

  // App version and live update verification endpoint
  const APP_VERSION = "3.1.0";
  const APP_RELEASE_TIME = Date.now();
  let resolvedBuildId = String(APP_RELEASE_TIME);
  try {
    const fsModule = await import("fs");
    const distHtmlPath = path.join(__dirname, "dist", "index.html");
    if (fsModule.default.existsSync(distHtmlPath)) {
      const stat = fsModule.default.statSync(distHtmlPath);
      resolvedBuildId = String(Math.floor(stat.mtimeMs));
    }
  } catch {
    // Fallback to server boot time
  }

  app.get("/api/version", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.json({
      version: APP_VERSION,
      buildId: resolvedBuildId,
      releaseTime: APP_RELEASE_TIME,
      name: "VoxArt Studio",
      timestamp: Date.now()
    });
  });

const STAGE_DIRECTION_PAREN_REGEX =
  /\((?=[^()]{1,90}\))[^()]*(?:\b(?:pause|silence|respir\w*|souffl\w*|soupir\w*|rir\w*|souri\w*|chuchot\w*|murmur\w*|voix|ton|style|rythm\w*|cadenc\w*|émot\w*|emot\w*|grave|doux|doucement|fort|lent|lentement|rapide|calme|intense|dramat\w*|solennel\w*|crescendo|decrescendo|ralent\w*|accélér\w*|acceler\w*|emphase|accent|musique|bruit|fond|sabar|kora|tama|balafon|xalam|riti|intro|outro|refrain|couplet|whisper\w*|laugh\w*|sigh\w*|breath\w*|beat|music|sfx|fx|tone|voice|slow\w*|fast|soft\w*|loud\w*)\b)[^()]*\)/gi;

function cleanTextForSpeech(text: string): string {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\*{3,}([^*]+)\*{3,}/g, '$1')
    .replace(/\*{2}([^*]+)\*{2}/g, '$1')
    .replace(/\*([^*\n\r]+)\*/g, '$1')
    .replace(/_{2}([^_]+)_{2}/g, '$1')
    .replace(/_([^_\n\r]+)_/g, '$1')
    .replace(/^[\s]*[\*\-•\+]\s+/gm, '')
    .replace(/\*/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[(?:respiration|souffle)\]/gi, '... ')
    .replace(/\[(?:pause|silence)(?:\s*\d+s?)?\]/gi, '... — ... ')
    .replace(/\[\/?(?:emphase|crescendo|murmure|ralentir|accelerando|fort|doux)\]/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/【[^】]*】/g, ' ')
    .replace(STAGE_DIRECTION_PAREN_REGEX, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^>\s+/gm, '')
    .replace(/^[-*_]{3,}\s*$/gm, '')
    .replace(/[ \t]+([.,:;?!])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

  // TTS API Endpoint with automatic model fallback for quota management
  app.post("/api/tts", async (req, res) => {
    try {
      const { text, voiceName = "Kore", model = "gemini-3.8-flash-lite-tts", style, customVoiceStyle, language, gender, multiSpeaker, speakers } = req.body;
      const sanitizedText = cleanTextForSpeech(text || "");
      const effectiveKey = extractEffectiveApiKey(req);

      if (!effectiveKey) {
        return res.status(200).json({ 
          fallback: true, 
          isKeyError: true, 
          message: "Clé API Gemini non configurée. Lecture vocale via synthèse locale." 
        });
      }
      const effectiveAi = getEffectiveAi(effectiveKey);

      if (!sanitizedText && (!speakers || speakers.length === 0)) {
        return res.status(400).json({ error: "Text or speakers dialogue is required" });
      }

      const serverEnvKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
      const canFallbackToServerEnv = !!(serverEnvKey && isValidGeminiKey(serverEnvKey) && effectiveKey !== serverEnvKey);
      const runWithKeyFallback = async (fn: (client: GoogleGenAI) => Promise<any>) => {
        try {
          return await fn(effectiveAi);
        } catch (err: any) {
          const msg = err?.message || String(err || "");
          const isBadKey = msg.includes("API key not valid") || msg.includes("API_KEY_INVALID");
          if (isBadKey && canFallbackToServerEnv) {
            console.warn("Client API key invalid on /api/tts, falling back to server GEMINI_API_KEY.");
            return await fn(serverAi);
          }
          throw err;
        }
      };

      const resolveBcp47Language = (lang?: string): string | undefined => {
        const l = String(lang || '').toLowerCase();
        if (!l) return undefined;
        if (l.includes('wolof')) return 'wo-SN';
        if (l.includes('fran') || l.includes('french')) return 'fr-FR';
        if (l.includes('angla') || l.includes('english')) return 'en-US';
        if (l.includes('espa') || l.includes('spanish')) return 'es-ES';
        if (l.includes('arab')) return 'ar-SA';
        if (l.includes('pulaar') || l.includes('fula')) return 'ff-SN';
        if (l.includes('portug')) return 'pt-PT';
        return undefined;
      };

      const bcp47Lang = resolveBcp47Language(language);
      const isWolof = bcp47Lang === 'wo-SN';

      let base64Audio: string | undefined;
      if (multiSpeaker && speakers && Array.isArray(speakers) && speakers.length === 2) {
        const speakerInputs = speakers.map((s: any) => ({
          type: "text" as const,
          text: `${s.name}: ${cleanTextForSpeech(s.text || "")}`,
          annotations: [
            {
              type: "speech_metadata" as const,
              speaker: String(s.name),
              style: String(s.style || (isWolof ? "Speak clearly and naturally in Senegalese Wolof (wo-SN)." : "Engaging podcast conversation tone")),
            },
          ],
        }));
        try {
          const interaction = await runWithKeyFallback((client) =>
            client.interactions.create({
              model: "gemini-3.8-flash-tts",
              input: speakerInputs,
              response_format: { type: "audio" },
              generation_config: {
                speech_config: {
                  speakers: speakers.map((s: any) => ({
                    speaker: String(s.name),
                    voice: s.voice || "Kore",
                  })),
                },
              },
              store: false,
            })
          );
          base64Audio = interaction?.output_audio?.data;
        } catch (multiErr: any) {
          console.warn("Multi-speaker interactions.create fallback:", multiErr?.message || multiErr);
          const response = await runWithKeyFallback((client) =>
            client.models.generateContent({
              model: "gemini-3.8-flash-tts",
              contents: [
                {
                  role: "user",
                  parts: speakers.map((s: any) => ({
                    text: `${s.name}: ${cleanTextForSpeech(s.text || "")}`,
                    speechMetadata: {
                      speaker: s.name,
                      style: s.style || "Engaging podcast conversation tone",
                    },
                  })),
                },
              ],
              config: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  multiSpeakerVoiceConfig: {
                    speakerVoiceConfigs: speakers.map((s: any) => ({
                      speaker: s.name,
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: s.voice || "Kore" },
                      },
                    })),
                  },
                },
              },
            })
          );
          base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        }
      } else {
        const cleanCustomStyle = typeof customVoiceStyle === 'string' ? customVoiceStyle.trim() : '';
        const cleanUserStyle = typeof style === 'string' ? style.trim() : '';
        // Avoid verbose meta-instructions for Wolof (e.g. mentioning "greetings" or phonetic lists),
        // which can trigger hallucinated words/numbers in TTS. Rely on the BCP-47 `language: "wo-SN"` config.
        const comprehensiveStyle = isWolof
          ? [
              cleanCustomStyle ? cleanCustomStyle : '',
              cleanUserStyle && (!cleanCustomStyle || !cleanCustomStyle.includes(cleanUserStyle)) ? cleanUserStyle : ''
            ].filter(Boolean).join('. ')
          : [
              language ? `Language: ${language}` : '',
              gender ? `Voice timbre: ${gender}` : '',
              cleanCustomStyle ? `Voice Design profile: ${cleanCustomStyle}` : '',
              cleanUserStyle && (!cleanCustomStyle || !cleanCustomStyle.includes(cleanUserStyle)) ? `Delivery style: ${cleanUserStyle}` : ''
            ].filter(Boolean).join('. ');

        // Empirically, gemini-3.8-flash-lite-tts delivers cleaner Wolof pronunciation and higher rate limits
        // than gemini-3.8-flash-tts; reserve flash-tts first only for custom Voice Design profiles.
        const preferredModel = isWolof
          ? (cleanCustomStyle ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts")
          : (cleanCustomStyle ? "gemini-3.8-flash-tts" : (model || "gemini-3.8-flash-lite-tts"));
        const fallbackModel = preferredModel === "gemini-3.8-flash-tts"
          ? "gemini-3.8-flash-lite-tts"
          : "gemini-3.8-flash-tts";
        const uniqueModels = Array.from(new Set([preferredModel, fallbackModel]));

        const isProhibitedContentError = (e: any): boolean => {
          const msg = String(e?.message || e?.error?.error?.message || '').toLowerCase();
          const code = String(e?.error?.error?.code || '').toLowerCase();
          return code === 'prohibited_content' || msg.includes('prohibited_content') || msg.includes('sensitive words');
        };

        let lastError;
        for (const m of uniqueModels) {
          try {
            const interactionInput = comprehensiveStyle
              ? [
                  {
                    type: "text" as const,
                    text: sanitizedText,
                    annotations: [
                      {
                        type: "speech_metadata" as const,
                        style: comprehensiveStyle,
                      },
                    ],
                  },
                ]
              : sanitizedText;

            const interaction = await runWithKeyFallback((client) =>
              client.interactions.create({
                model: m,
                input: interactionInput,
                response_format: { type: "audio" },
                generation_config: {
                  speech_config: [
                    {
                      ...(bcp47Lang ? { language: bcp47Lang } : {}),
                      voice: voiceName || "Kore",
                    },
                  ],
                },
                store: false,
              })
            );
            base64Audio = interaction?.output_audio?.data;
            if (base64Audio) break;
          } catch (e: any) {
            lastError = e;
            console.warn(`TTS interactions.create failed on ${m}, trying next...`, e?.message || e);
            if (isProhibitedContentError(e)) break;
          }
        }

        // Secondary compatibility fallback if interactions.create returned no audio (skip if safety-blocked)
        if (!base64Audio && !(lastError && isProhibitedContentError(lastError))) {
          for (const m of uniqueModels) {
            try {
              const response = await runWithKeyFallback((client) =>
                client.models.generateContent({
                  model: m,
                  contents: [
                    {
                      role: "user",
                      parts: [
                        {
                          text: sanitizedText,
                          ...(comprehensiveStyle ? { speechMetadata: { style: comprehensiveStyle } } : {}),
                        },
                      ],
                    },
                  ],
                  config: {
                    responseModalities: ["AUDIO"],
                    speechConfig: {
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: voiceName || "Kore" },
                      },
                    },
                  },
                })
              );
              base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
              if (base64Audio) break;
            } catch (e: any) {
              lastError = e;
            }
          }
        }

        if (!base64Audio) {
          throw lastError || new Error("No audio data returned from Gemini TTS engine.");
        }
      }

      if (!base64Audio) {
        throw new Error("No audio data returned from Gemini TTS engine.");
      }

      res.json({ audio: base64Audio, languageCode: bcp47Lang || null });
    } catch (err: any) {
      const errMsg = err?.message || String(err || "");
      const statusCode = err?.status || err?.statusCode;
      console.error("TTS endpoint error:", statusCode, errMsg);
      const isKey =
        errMsg.includes("API key not valid") ||
        errMsg.includes("API_KEY_INVALID") ||
        errMsg.includes("API key should be set");
      if (isKey) {
        return res.status(200).json({
          fallback: true,
          isKeyError: true,
          error: errMsg,
          message: "Clé API Gemini non reconnue ou invalide. Utilisation de la voix de synthèse locale."
        });
      }
      const lowerMsg = errMsg.toLowerCase();
      if (lowerMsg.includes("prohibited_content") || lowerMsg.includes("sensitive words")) {
        return res.status(400).json({
          error: "Certains mots du texte (souvent un faux positif en wolof) ont été bloqués par le filtre de sécurité Gemini. Essayez de reformuler légèrement la phrase."
        });
      }
      const isQuota = statusCode === 429 || errMsg.includes("RESOURCE_EXHAUSTED") || lowerMsg.includes("too_many_requests") || lowerMsg.includes("quota");
      if (isQuota) {
        return res.status(429).json({ 
          error: "Quota journalier gratuit Gemini atteint. Veuillez patienter ou configurer votre clé API dans les Paramètres." 
        });
      }
      return res.status(200).json({
        fallback: true,
        error: errMsg || "Erreur TTS",
        message: "Erreur de synthèse vocale Gemini. Lecture vocale locale activée."
      });
    }
  });

  // Server-side Embedding Endpoint for Knowledge Base RAG
  app.post("/api/embed", async (req, res) => {
    try {
      const { text } = req.body;
      if (!text || typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: "Text is required for embedding" });
      }

      const effectiveKey = extractEffectiveApiKey(req);
      if (!effectiveKey) {
        return res.json({ embedding: new Array(768).fill(0.1), fallback: true });
      }

      const effectiveAi = getEffectiveAi(effectiveKey);
      const embedModels = ["gemini-embedding-2-preview", "text-embedding-004"];
      let values: number[] | null = null;
      let lastErr: any = null;

      for (const m of embedModels) {
        try {
          const embedRes = await effectiveAi.models.embedContent({
            model: m,
            contents: text.substring(0, 2000),
          });
          const resAny = embedRes as any;
          values = resAny?.embedding?.values || resAny?.embeddings?.[0]?.values || null;
          if (values && values.length > 0) break;
        } catch (e: any) {
          lastErr = e;
        }
      }

      if (!values) {
        console.warn("Embedding API warning, using fallback vector:", lastErr?.message || lastErr);
        return res.json({ embedding: new Array(768).fill(0.1), fallback: true });
      }

      res.json({ embedding: values });
    } catch (err: any) {
      console.error("Embedding server error:", err);
      res.json({ embedding: new Array(768).fill(0.1), fallback: true });
    }
  });

  // Sentiment & Voice Style Analysis Endpoint powered by Gemini Flash
  app.post("/api/sentiment-analysis", async (req, res) => {
    const fallbackResult = {
      sentiment: "Poétique / Méditatif",
      moodEmoji: "✨",
      explanation: "Style poétique et immersif adapté à l'oralité.",
      suggestedDomain: "ridialart",
      suggestedStyleLabel: "Synesthésie Plastique RidiaLArt",
      suggestedStyleVal: "prosodie artistique et synesthésique reliant le verbe à la matière, variations de dynamique, résonance de calebasse et de djembé",
      speechPaceTip: "Tempo modéré avec pauses"
    };

    try {
      const { text } = req.body;
      if (!text || typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: "Text is required for sentiment analysis" });
      }

      const effectiveKey = extractEffectiveApiKey(req);

      if (!effectiveKey) {
        return res.json(fallbackResult);
      }

      const effectiveAi = getEffectiveAi(effectiveKey);

      const prompt = `Tu es un expert ingénieur du son et directeur artistique vocal pour VoxArt (Studio RidiaLArt-Vision).
Analyse minutieusement la tonalité, le sentiment, les émotions et le rythme du texte ci-dessous pour recommander la configuration de style vocal la plus percutante.

Options de styles disponibles dans VoxArt :
1. Domaine "art" :
   - Label: "Poétique & Rythmé (Synesthésique)"
     Val: "prosodie artistique et musicale, variations de rythme, pauses expressives, grande chaleur humaine et phrasé vibrant"
   - Label: "Conte Traditionnel / Griot"
     Val: "interprétation de conteur traditionnel, voix vivante, imagée, chaleureuse, habitée par l'oralité et le souffle"
   - Label: "Slam & Performance Urbaine"
     Val: "déclamation scandée, percutante, pleine d'énergie, de nuances et d'émotion brute"

2. Domaine "cinema" :
   - Label: "Voix Off Documentaire / Court-métrage"
     Val: "voix de cinéma immersive, texturée, grave, posée et chargée d'émotion narrative"
   - Label: "Dramatique & Intense"
     Val: "tension dramatique palpable, intonation profonde, mystérieuse et captivante"

3. Domaine "education" :
   - Label: "Narratif & Pédagogique"
     Val: "voix claire, bienveillante, chaleureuse et très expressive"

4. Domaine "marketing" :
   - Label: "Pub & Podcast Dynamique"
     Val: "ton enthousiaste, accrocheur, moderne, vivant et percutant"
   - Label: "Corporate Élégant"
     Val: "voix posée, professionnelle, inspirante et convaincante"

5. Domaine "journalism" :
   - Label: "Reportage & Récit"
     Val: "ton journalistique vivant, incarné, sérieux mais doté d'une vraie présence humaine"

6. Domaine "general" :
   - Label: "Naturel & Expressif"
     Val: "voix naturelle, humaine, chaleureuse et équilibrée"

7. Domaine "ridialart" (Afrofuturisme Endogène & Oralité Africaine) :
   - Label: "Taasu & Scansion Oratoire"
     Val: "déclamation oratoire scandée dans la tradition du Taasu sénégalais, tempo percutant, verve poétique, assonances rythmées et souffle habité"
   - Label: "Griot & Épopée Ancestrale"
     Val: "voix de griot gardien des récits sacrés, louanges solennelles, voix texturée, habitée par l'oralité et les généalogies"
   - Label: "Synesthésie Plastique RidiaLArt"
     Val: "prosodie artistique et synesthésique reliant le verbe à la matière, variations de dynamique, résonance de calebasse et de djembé"
   - Label: "Dub Roots & Poésie Mystique"
     Val: "déclamation méditative, phrasé profond et posé, présence chaleureuse imprégnée d'écho spatial et de spiritualité"

Texte à analyser :
"""
${text.slice(0, 3000)}
"""

Retourne impérativement un objet JSON strict avec :
- sentiment: "Positif / Enthousiaste" | "Dramatique / Sombre" | "Poétique / Méditatif" | "Éducatif / Explicatif" | "Énergique / Promotionnel" | "Informatif / Neutre" | "Oralité Sacrée / Griot / Taasu"
- moodEmoji: emoji représentatif (ex: 🎭, ✨, 🔥, 📖, ⚡, 🎙️, 🥁)
- explanation: une brève explication (max 1 phrase percutante en français) de pourquoi ce style sublime le texte.
- suggestedDomain: le domaine correspondant exactement ("art" | "cinema" | "education" | "marketing" | "journalism" | "general" | "ridialart")
- suggestedStyleLabel: le label exact du style choisi
- suggestedStyleVal: la valeur textuelle exacte 'val' du style
- speechPaceTip: conseil expressif de tempo ("Tempo modéré avec pauses", "Rythme vif et soutenu", "Scansion cadencée avec silences habités", etc.)`;

      const sentimentModelsChain = ["gemini-3.1-flash-lite", "gemini-flash-latest", "gemini-3.8-flash"];
      let response;

      for (const m of sentimentModelsChain) {
        try {
          response = await effectiveAi.models.generateContent({
            model: m,
            contents: prompt,
            config: {
              responseMimeType: "application/json",
            },
          });
          if (response && response.text) break;
        } catch (e: any) {
          const eMsg = e?.message || "";
          if (eMsg.includes("API key not valid") || eMsg.includes("API_KEY_INVALID")) {
            return res.json(fallbackResult);
          }
        }
      }

      if (!response || !response.text) {
        return res.json(fallbackResult);
      }

      const responseText = response.text || "{}";
      const parsed = JSON.parse(responseText);
      res.json(parsed);
    } catch (_err: any) {
      res.json(fallbackResult);
    }
  });

  // Analyze an uploaded reference image for Keman AI Knowledge Base (Vision -> structured fiche)
  app.post("/api/analyze-reference-image", async (req, res) => {
    try {
      const { imageBase64, mimeType, hintTitle, hintCategory } = req.body || {};
      const effectiveKey = extractEffectiveApiKey(req);
      if (!effectiveKey) {
        return res.status(401).json({
          error: "Clé API Gemini requise pour analyser automatiquement l'image de référence."
        });
      }

      if (typeof imageBase64 !== "string" || imageBase64.length < 20 || imageBase64.length > 6_000_000) {
        return res.status(400).json({ error: "Image base64 invalide ou trop volumineuse." });
      }
      const allowedMime = typeof mimeType === "string" && /^image\/(jpeg|jpg|png|webp)$/i.test(mimeType)
        ? mimeType
        : "image/jpeg";

      const effectiveAi = getEffectiveAi(effectiveKey);
      const validCategories = ["axes", "organologie", "vestimentaire", "bogolan", "attaya", "contes"];
      const safeHintTitle = typeof hintTitle === "string" ? hintTitle.trim().slice(0, 120) : "";
      const safeHintCategory = typeof hintCategory === "string" && validCategories.includes(hintCategory) ? hintCategory : "";

      const visionPrompt = `Tu es Keman AI (Studio RidiaLArt-Vision), expert en patrimoine culturel sénégalais & ouest-africain, organologie traditionnelle, costume traditionnel (Yëre Wolof, Mbubb, Tubëy, Tiaya, Manjak, Bazin) et direction artistique Afrofuturiste Endogène.

Analyse minutieusement cette IMAGE DE RÉFÉRENCE destinée à enrichir la Base de Connaissance officielle de Keman AI.
${safeHintTitle ? `Titre indicatif fourni par l'utilisateur : "${safeHintTitle}".` : ""}
${safeHintCategory ? `Catégorie indicative : "${safeHintCategory}".` : ""}

Retourne un objet JSON strict avec :
1. "title" : titre court, clair et précis en français (max 90 caractères).
2. "category" : obligatoirement une des valeurs exactes : "axes", "organologie", "vestimentaire", "bogolan", "attaya", ou "contes".
3. "description" : fiche technique complète en français (1200 à 2500 caractères max), structurée pour guider fidèlement les futurs prompts visuels et critiques de Keman AI :
   - Éléments authentiques visibles (proportions, anatomie exacte d'instrument ou de tenue, matériaux, couleurs, posture de jeu, ornements).
   - Mots-clés visuels précis (français + termes clés en anglais utiles pour les générateurs d'images).
   - Erreurs / clichés à éviter absolument pour rester fidèle à cette référence.

N'invente aucun détail absent de l'image.`;

      const visionModels = ["gemini-3.1-flash-lite", "gemini-flash-latest", "gemini-3.8-flash"];
      let response;
      let lastError: any;

      for (const m of visionModels) {
        try {
          response = await effectiveAi.models.generateContent({
            model: m,
            contents: [
              {
                role: "user",
                parts: [
                  { text: visionPrompt },
                  {
                    inlineData: {
                      mimeType: allowedMime,
                      data: imageBase64
                    }
                  }
                ]
              }
            ],
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  category: { type: Type.STRING },
                  description: { type: Type.STRING }
                },
                required: ["title", "category", "description"]
              }
            }
          });
          if (response && response.text) break;
        } catch (err: any) {
          lastError = err;
          const msg = err?.message || "";
          if (msg.includes("API key not valid") || msg.includes("API_KEY_INVALID")) {
            return res.status(401).json({ error: "Clé API Gemini invalide ou expirée." });
          }
        }
      }

      if (!response || !response.text) {
        throw lastError || new Error("Impossible d'analyser cette image avec Gemini Vision.");
      }

      const parsed = JSON.parse(response.text);
      const normalizedCat = validCategories.includes(parsed.category)
        ? parsed.category
        : (safeHintCategory || "organologie");

      return res.json({
        title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim().slice(0, 180) : (safeHintTitle || "Référence visuelle"),
        category: normalizedCat,
        description: typeof parsed.description === "string" ? parsed.description.trim().slice(0, 15000) : ""
      });
    } catch (err: any) {
      console.warn("Analyze reference image warning:", err?.message || err);
      const msg = err?.message || "";
      const isQuota = msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota") || err?.status === 429;
      return res.status(isQuota ? 429 : 500).json({
        error: isQuota
          ? "Quota Gemini temporairement atteint pendant l'analyse de l'image."
          : (msg || "Erreur lors de l'analyse de l'image de référence.")
      });
    }
  });

  // Analyze a knowledge submission (Phase 1 Airlock pre-analysis: metadata extraction + conflict detection)
  app.post("/api/analyze-submission", async (req, res) => {
    const { title, content, category, instrument, etape_protocole, existingSummaries } = req.body || {};
    const safeTitle = typeof title === "string" ? title.trim().slice(0, 200) : "";
    const safeContent = typeof content === "string" ? content.trim().slice(0, 8000) : "";

    const fallbackHeuristic = () => {
      const lower = `${safeTitle} ${safeContent}`.toLowerCase();
      let detInstrument = typeof instrument === "string" && instrument !== "aucun" ? instrument : "aucun";
      if (detInstrument === "aucun") {
        if (lower.includes("kora")) detInstrument = "kora";
        else if (lower.includes("sabar")) detInstrument = "sabar";
        else if (lower.includes("tama")) detInstrument = "tama";
        else if (lower.includes("xalam") || lower.includes("khalam")) detInstrument = "xalam";
        else if (lower.includes("riti") || lower.includes("nyanyeru")) detInstrument = "riti";
        else if (lower.includes("balafon")) detInstrument = "balafon";
        else if (lower.includes("flûte") || lower.includes("flute") || lower.includes("tambin")) detInstrument = "flute";
        else if (lower.includes("griot") || lower.includes("taasu")) detInstrument = "voix_griot";
      }
      let detEtape = typeof etape_protocole === "string" && etape_protocole !== "transversal" ? etape_protocole : "transversal";
      if (detEtape === "transversal") {
        if (/étape\s*1|observation|patrimoine|organolog|posture/.test(lower)) detEtape = "1_observation";
        else if (/étape\s*2|esquisse|déconstruction|abstrait/.test(lower)) detEtape = "2_esquisse";
        else if (/étape\s*3|synesthésie|polyrythmie|palette/.test(lower)) detEtape = "3_synesthesie";
        else if (/étape\s*4|transposition|montage|sous-titre|9:16|16:9/.test(lower)) detEtape = "4_transposition";
      }
      const detCategory = typeof category === "string" && category ? category : "organologie";
      return {
        instrument: detInstrument,
        etape_protocole: detEtape,
        category: detCategory,
        summary: `Fiche orientée « ${detInstrument} » (${detEtape}) prête pour vérification humaine.`,
        conflictWarning: "",
        improvementSuggestions: [
          "Vérifier la précision terminologique (wolof/pulaar/mandingue) et les matériaux exacts.",
          "Préciser le lien avec le protocole RidiaLArt en 4 étapes si applicable."
        ],
      };
    };

    if (!safeTitle || !safeContent) {
      return res.status(400).json({ error: "Titre et contenu requis pour l'analyse préliminaire." });
    }

    const effectiveKey = extractEffectiveApiKey(req);
    if (!effectiveKey) {
      return res.json(fallbackHeuristic());
    }

    try {
      const effectiveAi = getEffectiveAi(effectiveKey);
      const validInstruments = ["kora", "sabar", "xalam", "riti", "tama", "balafon", "flute", "voix_griot", "multi", "aucun"];
      const validEtapes = ["1_observation", "2_esquisse", "3_synesthesie", "4_transposition", "transversal"];
      const validCategories = ["axes", "organologie", "vestimentaire", "bogolan", "attaya", "contes", "prompt_templates"];

      const prompt = `Tu es l'assistant d'audit du Sas de Validation Human-in-the-Loop de Studio RidiaLArt-Vision.
Analyse cette proposition avant soumission/validation administrateur.

Titre : ${safeTitle}
Catégorie déclarée : ${category || "non précisée"}
Instrument déclaré : ${instrument || "non précisé"}
Étape protocole déclarée : ${etape_protocole || "transversal"}
Contenu :
"""
${safeContent.slice(0, 4000)}
"""
${Array.isArray(existingSummaries) && existingSummaries.length > 0 ? `\nExtraits existants similaires dans la base :\n${existingSummaries.slice(0, 5).map((s: any, i: number) => `- [${i + 1}] ${String(s).slice(0, 260)}`).join("\n")}` : ""}

Retourne un JSON strict avec :
- instrument : une des valeurs exactes (${validInstruments.join(", ")})
- etape_protocole : une des valeurs exactes (${validEtapes.join(", ")})
- category : une des valeurs exactes (${validCategories.join(", ")})
- summary : synthèse claire en français (1-2 phrases max)
- conflictWarning : éventuel conflit doctrinal, doublon exact ou cliché détecté ("" si aucun)
- improvementSuggestions : tableau de 2 pistes concrètes pour améliorer la fiche.`;

      const modelsToTry = ["gemini-3.1-flash-lite", "gemini-flash-latest"];
      for (const m of modelsToTry) {
        try {
          const response = await effectiveAi.models.generateContent({
            model: m,
            contents: prompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  instrument: { type: Type.STRING },
                  etape_protocole: { type: Type.STRING },
                  category: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  conflictWarning: { type: Type.STRING },
                  improvementSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["instrument", "etape_protocole", "category", "summary", "conflictWarning", "improvementSuggestions"]
              }
            }
          });
          if (response?.text) {
            const parsed = JSON.parse(response.text);
            return res.json({
              instrument: validInstruments.includes(parsed.instrument) ? parsed.instrument : fallbackHeuristic().instrument,
              etape_protocole: validEtapes.includes(parsed.etape_protocole) ? parsed.etape_protocole : fallbackHeuristic().etape_protocole,
              category: validCategories.includes(parsed.category) ? parsed.category : fallbackHeuristic().category,
              summary: typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, 600) : fallbackHeuristic().summary,
              conflictWarning: typeof parsed.conflictWarning === "string" ? parsed.conflictWarning.trim().slice(0, 450) : "",
              improvementSuggestions: Array.isArray(parsed.improvementSuggestions) ? parsed.improvementSuggestions.slice(0, 3).map(String) : fallbackHeuristic().improvementSuggestions,
            });
          }
        } catch {
          // try fallback
        }
      }
      return res.json(fallbackHeuristic());
    } catch {
      return res.json(fallbackHeuristic());
    }
  });

  // Phase 3: Cultural Judge Evaluator against RidiaLArt Doctrine & 4-Step Protocol
  app.post("/api/judge-knowledge", async (req, res) => {
    const { title, content, category, instrument, etape_protocole } = req.body || {};
    const safeTitle = typeof title === "string" ? title.trim().slice(0, 200) : "";
    const safeContent = typeof content === "string" ? content.trim().slice(0, 8000) : "";

    if (!safeTitle || !safeContent) {
      return res.status(400).json({ error: "Titre et contenu requis pour l'évaluation culturelle." });
    }

    const computeHeuristicJudge = () => {
      const lower = `${safeTitle} ${safeContent}`.toLowerCase();
      let score = 68;
      const strengths: string[] = [];
      const culturalIssues: string[] = [];

      if (safeContent.length >= 180) { score += 10; strengths.push("Contenu substantiel et exploitable en contexte RAG."); }
      else { culturalIssues.push("Contenu encore court : ajouter des détails organologiques, historiques ou plastiques."); }

      if (/(kora|sabar|xalam|riti|tama|balafon|flûte|flute|wolof|sérère|pulaar|mandingue|dakar|casamance|sénégal|senegal)/.test(lower)) {
        score += 12;
        strengths.push("Ancrage culturel sénégalais / ouest-africain explicite.");
      } else {
        culturalIssues.push("Ancrage géographique ou culturel sénégalais/africain peu explicite.");
      }

      if (/(observation|esquisse|synesthésie|synesthesie|polyrythmie|transposition|protocole|posture|césure)/.test(lower)) {
        score += 8;
        strengths.push("Vocabulaire aligné avec le protocole de création en 4 étapes.");
      }

      if (/(wakanda|panther|safari générique|tribu sauvage|sorcier vaudou)/.test(lower)) {
        score -= 30;
        culturalIssues.push("Présence possible de clichés génériques à proscrire selon la charte RidiaLArt.");
      }

      score = Math.max(0, Math.min(100, score));
      const verdict = score >= 78 ? "conforme" : score >= 50 ? "a_enrichir" : "hors_doctrine";
      return {
        score,
        verdict,
        summary: `Score estimé ${score}/100 (${verdict === "conforme" ? "Conforme à la doctrine" : verdict === "a_enrichir" ? "À enrichir" : "Hors doctrine"}).`,
        strengths,
        culturalIssues,
        suggestedFix: culturalIssues.length > 0
          ? "Préciser l'instrument ou la posture exacte, l'origine géographique au Sénégal et le lien avec l'une des 4 étapes du protocole."
          : "Prêt pour examen et validation administrateur.",
      };
    };

    const effectiveKey = extractEffectiveApiKey(req);
    if (!effectiveKey) {
      return res.json(computeHeuristicJudge());
    }

    try {
      const effectiveAi = getEffectiveAi(effectiveKey);
      const judgePrompt = `Tu es le Modèle-Juge Culturel de Studio RidiaLArt-Vision (Ngaparou / Dakar, Sénégal).
Évalue rigoureusement la conformité doctrinale de cette fiche avant validation administrateur :
- Critère 1 : Fidélité culturelle au patrimoine sénégalais & africain (zéro cliché hollywoodien, zéro confusion d'instruments).
- Critère 2 : Alignement avec le protocole RidiaLArt en 4 étapes (1. Observation/Patrimoine -> 2. Esquisse/Déconstruction abstraite -> 3. Synesthésie/Polyrythmie plastique -> 4. Transposition numérique).
- Critère 3 : Clarté actionnable pour le montage, la voix off ou la direction artistique.

Titre : ${safeTitle}
Catégorie : ${category || "general"} | Instrument : ${instrument || "aucun"} | Étape : ${etape_protocole || "transversal"}
Contenu :
"""
${safeContent.slice(0, 4500)}
"""

Retourne un JSON strict :
- score : entier 0 à 100
- verdict : "conforme" | "a_enrichir" | "hors_doctrine"
- summary : verdict court en français (1-2 phrases)
- strengths : 1 à 3 points forts
- culturalIssues : liste des imprécisions ou clichés détectés (vide si RAS)
- suggestedFix : conseil concret de correction avant approbation.`;

      const modelsToTry = ["gemini-3.1-flash-lite", "gemini-flash-latest"];
      for (const m of modelsToTry) {
        try {
          const response = await effectiveAi.models.generateContent({
            model: m,
            contents: judgePrompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  score: { type: Type.NUMBER },
                  verdict: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                  culturalIssues: { type: Type.ARRAY, items: { type: Type.STRING } },
                  suggestedFix: { type: Type.STRING }
                },
                required: ["score", "verdict", "summary", "strengths", "culturalIssues", "suggestedFix"]
              }
            }
          });
          if (response?.text) {
            const parsed = JSON.parse(response.text);
            const rawScore = Number(parsed.score);
            const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 75;
            const verdict = parsed.verdict === "conforme" || parsed.verdict === "a_enrichir" || parsed.verdict === "hors_doctrine"
              ? parsed.verdict
              : score >= 78 ? "conforme" : score >= 50 ? "a_enrichir" : "hors_doctrine";
            return res.json({
              score,
              verdict,
              summary: typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, 500) : "Évaluation terminée.",
              strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 4).map(String) : [],
              culturalIssues: Array.isArray(parsed.culturalIssues) ? parsed.culturalIssues.slice(0, 4).map(String) : [],
              suggestedFix: typeof parsed.suggestedFix === "string" ? parsed.suggestedFix.trim().slice(0, 600) : "",
            });
          }
        } catch {
          // continue fallback chain
        }
      }
      return res.json(computeHeuristicJudge());
    } catch {
      return res.json(computeHeuristicJudge());
    }
  });

  // AI Agent Chat Endpoint powered by Gemini with RAG priority, Web Search grounding, 4-Step Protocol & Traceability
  app.post("/api/chat", async (req, res) => {
    try {
      const { messages, currentText, mode, literaryContext, knowledgeContext, localDocumentsContext, enableWebSearch, protocolStep } = req.body;
      const effectiveKey = extractEffectiveApiKey(req);

      if (!effectiveKey) {
        return res.status(200).json({ 
          reply: mode === 'literary_expert'
            ? "Pour activer l'Assistant Expert en Littérature & Création Poétique avec Gemini, veuillez configurer votre clé API Gemini dans les Paramètres ⚙️ (ou dans Settings > Secrets). Vous pouvez néanmoins utiliser librement l'éditeur de slam, le compteur de temps de parole et les marqueurs scéniques."
            : "Bonjour ! Pour activer toutes les capacités d'analyse et de génération de scénarios RidiaLArt avec Gemini, veuillez renseigner votre clé API Gemini (gratuite sur aistudio.google.com) dans les Paramètres ⚙️. En attendant, toutes les fonctions du Studio Vocal, des rythmes traditionnels et de la Bibliothèque fonctionnent librement !"
        });
      }
      const effectiveAi = getEffectiveAi(effectiveKey);

      const isLiteraryExpert = mode === 'literary_expert';
      const reqCadence = Number(literaryContext?.cadenceWpm);
      const validCadence = Number.isFinite(reqCadence) && reqCadence >= 60 && reqCadence <= 240 ? Math.round(reqCadence) : 0;
      const reqTargetDur = Number(literaryContext?.targetDurationSec);
      const validTargetDur = Number.isFinite(reqTargetDur) && reqTargetDur >= 5 && reqTargetDur <= 600 ? Math.round(reqTargetDur) : 0;
      const targetSpokenWords =
        validTargetDur > 0
          ? Math.max(10, Math.round((validTargetDur / 60) * (validCadence || 130) * 0.86))
          : 0;

      const ctxDetails = literaryContext && typeof literaryContext === 'object'
        ? [
            literaryContext.movement ? `Courant artistique/littéraire visé : ${literaryContext.movement}` : '',
            literaryContext.form ? `Forme poétique / style : ${literaryContext.form}` : '',
            literaryContext.language ? `Langue / registre : ${literaryContext.language}` : '',
            validCadence > 0 ? `Cadence de déclamation ciblée : ~${validCadence} mots/minute` : '',
            validTargetDur > 0
              ? `Durée audio cible stricte : ~${validTargetDur} secondes. Calibre impérativement le poème autour de ${Math.max(8, Math.round(targetSpokenWords * 0.9))} à ${Math.round(targetSpokenWords * 1.1)} mots parlés au total (hors balises entre crochets) avec des vers courts et percutants (6 à 11 mots par ligne pour un affichage lisible en sous-titres smartphone 9:16).`
              : '',
            typeof literaryContext.includeMarkers === 'boolean'
              ? `Inclure les marqueurs scéniques VoxArt ([respiration], [pause], [silence 2s], [emphase]...[/emphase], [crescendo]...[/crescendo], [murmure]...[/murmure]) : ${literaryContext.includeMarkers ? 'OUI' : 'NON'}`
              : '',
          ].filter(Boolean).join('\n')
        : '';

      const LITERARY_POETRY_EXPERT_PROMPT = `Tu es le Maître Littéraire & Poète Expert de VoxArt Studio.
Tu possèdes une érudition encyclopédique et une pratique vivante de :
1. **L'Histoire de la Littérature et des Courants Artistiques** : Antiquité gréco-romaine et égyptienne, Poésie médiévale (troubadours, chansons de geste), Renaissance & Pléiade (Ronsard, Du Bellay), Baroque & Classicisme (Racine, La Fontaine), Lumières, Romantisme (Hugo, Lamartine, Musset), Parnasse, Symbolisme (Baudelaire, Verlaine, Rimbaud, Mallarmé), Surréalisme & Dada (Breton, Éluard, Desnos), Harlem Renaissance (Langston Hughes), Négritude & Oralité Africaine (Léopold Sédar Senghor, Aimé Césaire, Léon-Gontran Damas, Birago Diop, tradition des Griots et dyéli d'Afrique de l'Ouest), Beat Generation (Ginsberg, Kerouac), Spoken Word & Slam contemporain (Marc Kelly Smith, Grand Corps Malade, Abd al Malik, Souleymane Diamanka, Gaël Faye), ainsi que l'Afrofuturisme poétique et la pensée RidiaLArt.
2. **La Prosodie, la Métrique et l'Art de l'Écriture** : alexandrin (césure à l'hémistiche 6/6), décasyllabe, octosyllabe, sonnet, ballade, pantoum, haïku, ode, élégie, vers libre, prose poétique, rimes (plates, croisées, embrassées, riches/suffisantes/pauvres), figures de style (anaphore, métaphore filée, allitération, assonance, chiasme, oxymore, hypotypose, prétérition), rythme respiratoire et musicalité orale.
3. **L'Interprétation Scénique, Cadence & Durée** : Tu sais sculpter ou adapter des textes destinés à être déclamés à voix haute avec un débit précis (de 105 à 180 mots/min) et calibrés exactement sur une durée cible (ex. 15s, 30s, 60s). Lorsque l'utilisateur souhaite des repères d'interprétation ou écrit pour le studio Slam/Vocal, tu intègres avec finesse les marqueurs scéniques VoxArt : \`[respiration]\`, \`[pause]\`, \`[silence 2s]\`, \`[emphase]...[/emphase]\`, \`[crescendo]...[/crescendo]\`, \`[murmure]...[/murmure]\`, \`[ralentir]...[/ralentir]\`, et \`—\` (césure).

Règles de réponse :
- Réponds toujours en français (sauf si l'utilisateur demande une autre langue comme l'anglais ou le wolof, ou un poème bilingue).
- Sois précis, cultivé, inspirant et pédagogique quand on te demande l'histoire d'un courant, une analyse stylistique, des rimes ou des conseils d'écriture.
- Dès que tu crées, réécris ou adaptes un poème / texte de slam prêt à être récité, place IMPÉRATIVEMENT le texte final du poème seul dans un bloc de code balisé \`\`\`poeme\n...\n\`\`\` (sans commentaire à l'intérieur du bloc), afin que l'utilisateur puisse l'envoyer en un clic dans son éditeur vocal ou slam.
${ctxDetails ? `\nParamètres souhaités par l'auteur :\n${ctxDetails}` : ''}`;

      const matchedReferenceImages: Array<{ title: string; category: string; mimeType: string; data: string }> = [];
      const ragSources: Array<{
        id?: string;
        title: string;
        category: string;
        instrument?: string;
        etape_protocole?: string;
        source?: string;
        score?: number;
      }> = [];

      const safeKnowledgeItems = Array.isArray(knowledgeContext)
        ? knowledgeContext
            .filter((item: any) => item && typeof item.content === 'string' && item.content.trim())
            .slice(0, 5)
            .map((item: any, idx: number) => {
              const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim().slice(0, 140) : `Document ${idx + 1}`;
              const category = typeof item.category === 'string' && item.category.trim() ? item.category.trim().slice(0, 50) : 'general';
              const instrument = typeof item.instrument === 'string' && item.instrument.trim() ? item.instrument.trim() : undefined;
              const etape = typeof item.etape_protocole === 'string' && item.etape_protocole.trim() ? item.etape_protocole.trim() : undefined;
              const source = typeof item.source === 'string' && item.source.trim() ? item.source.trim() : 'doctrine_ridialart';
              const score = typeof item.score === 'number' ? item.score : undefined;
              const content = item.content.trim().slice(0, 2000);
              let hasRefImg = false;
              if (
                matchedReferenceImages.length < 2 &&
                typeof item.referenceImage === 'string' &&
                item.referenceImage.length <= 200_000
              ) {
                const match = item.referenceImage.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
                if (match) {
                  hasRefImg = true;
                  matchedReferenceImages.push({
                    title,
                    category,
                    mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase(),
                    data: match[2],
                  });
                }
              }
              ragSources.push({
                ...(typeof item.id === 'string' ? { id: item.id } : {}),
                title,
                category,
                ...(instrument ? { instrument } : {}),
                ...(etape ? { etape_protocole: etape } : {}),
                source,
                ...(score !== undefined ? { score } : {}),
              });
              const metaLabel = [category, instrument && instrument !== 'aucun' ? instrument : '', etape && etape !== 'transversal' ? etape : ''].filter(Boolean).join(' · ');
              return `[Base interne validée #${idx + 1} — ${title} (${metaLabel})${hasRefImg ? ' · Image de référence jointe' : ''}]\n${content}`;
            })
        : [];

      const knowledgeSection = safeKnowledgeItems.length > 0
        ? `\n\n=== BASE INTERNE VALIDÉE (STUDIO RIDIALART-VISION · PRIORITÉ #1) ===\nCes extraits proviennent de la base documentaire validée par l'administrateur. Appuie-toi d'abord sur eux :\n\n${safeKnowledgeItems.join('\n\n')}`
        : '\n\n=== BASE INTERNE VALIDÉE ===\nAucune fiche interne validée directement trouvée pour cette requête précise.';

      const activeProtocolStep = typeof protocolStep === 'string' && protocolStep.trim() ? protocolStep.trim() : 'auto';
      const protocolStepDirective = activeProtocolStep !== 'auto'
        ? `\n\n=== FOCUS PROTOCOLE EN 4 ÉTAPES : ${activeProtocolStep} ===\nOrdonne explicitement ton accompagnement autour de cette étape fondatrice tout en respectant la progression Observation -> Esquisse -> Synesthésie -> Transposition.`
        : '';

      // Agentic Web Search Grounding (executed only after RAG check, when web is enabled and useful)
      const lastMessageObj = messages[messages.length - 1];
      const userQueryText = String(lastMessageObj?.content || '').trim();
      const topRagScore = ragSources.reduce((mx, r) => Math.max(mx, r.score ?? 0.6), 0);
      const needsExternalWeb =
        !isLiteraryExpert &&
        enableWebSearch !== false &&
        Boolean(userQueryText) &&
        !lastMessageObj?.attachment &&
        (ragSources.length === 0 ||
          topRagScore < 0.52 ||
          /\b(web|internet|actualit|cherche|recherche|qui est|cite|citer|cité|nomme|biograph|maitre|maître|histoire|palmarès|senegalais|sénégalais)\b/i.test(userQueryText));

      const webSources: Array<{ url: string; title?: string }> = [];
      let webBriefingText = '';
      const safeLocalDocs = Array.isArray(localDocumentsContext)
        ? localDocumentsContext
            .filter((d: any) => d && typeof d.content === 'string' && d.content.trim())
            .slice(0, 4)
            .map((d: any, idx: number) => {
              const title = typeof d.title === 'string' && d.title.trim() ? d.title.trim().slice(0, 140) : `Document local #${idx + 1}`;
              const pathLabel = typeof d.path === 'string' && d.path.trim() ? d.path.trim().slice(0, 220) : title;
              const body = d.content.trim().slice(0, 12000);
              return `[Document local #${idx + 1} — ${title} (${pathLabel})]\n${body}`;
            })
        : [];

      const localDocumentsSection = safeLocalDocs.length > 0
        ? `\n\n=== DOCUMENTS DU TÉLÉPHONE & PROJETS VOXART LUS LOCALEMENT ===\nL'utilisateur t'a demandé de consulter ou de rédiger un rapport à partir de ces documents présents sur son appareil. Lis-les attentivement, réponds fidèlement à leur contenu et cite exactement le nom du document et son dossier :\n\n${safeLocalDocs.join('\n\n')}`
        : '';

      const toolsInvoked: string[] = [];
      if (Array.isArray(knowledgeContext)) {
        toolsInvoked.push('rag_search');
      }
      if (safeLocalDocs.length > 0) {
        toolsInvoked.push('device_documents_read');
      }

      if (needsExternalWeb) {
        toolsInvoked.push('web_search');
        try {
          const searchPrompt = `Recherche factuelle concise en français pour compléter une réponse Studio RidiaLArt-Vision (sans inventer de faits) : "${userQueryText.slice(0, 600)}". Donne des noms vérifiés, repères historiques ou organologiques sourcés.`;
          let gotSearchResult = false;
          try {
            const interaction = await effectiveAi.interactions.create({
              model: "gemini-helium",
              input: searchPrompt,
              tools: [{ type: "google_search" }],
              store: false,
            });
            if (interaction?.output_text) {
              webBriefingText = String(interaction.output_text).trim().slice(0, 2200);
              gotSearchResult = true;
            }
            for (const step of interaction.steps ?? []) {
              if (step.type === "model_output") {
                for (const block of step.content ?? []) {
                  if (block.type === "text") {
                    for (const ann of block.annotations ?? []) {
                      if (ann.type === "url_citation" && ann.url && /^https:\/\//i.test(ann.url)) {
                        if (!webSources.some((s) => s.url === ann.url)) {
                          webSources.push({ url: ann.url, title: ann.title || undefined });
                        }
                      }
                    }
                  }
                }
              }
            }
          } catch {
            // Fallback to generateContent googleSearch grounding if Interactions API tier is unavailable
          }

          if (!gotSearchResult) {
            try {
              const gRes = await effectiveAi.models.generateContent({
                model: "gemini-3.1-flash-lite",
                contents: searchPrompt,
                config: {
                  tools: [{ googleSearch: {} }],
                },
              });
              if (gRes?.text) {
                webBriefingText = String(gRes.text).trim().slice(0, 2200);
              }
              const chunks = (gRes as any)?.candidates?.[0]?.groundingMetadata?.groundingChunks;
              if (Array.isArray(chunks)) {
                for (const ch of chunks) {
                  const uri = ch?.web?.uri;
                  if (typeof uri === 'string' && /^https:\/\//i.test(uri)) {
                    if (!webSources.some((s) => s.url === uri)) {
                      webSources.push({ url: uri, title: ch?.web?.title || undefined });
                    }
                  }
                }
              }
            } catch {
              // Silent fallback if grounding tool is restricted on key tier
            }
          }
        } catch {
          // Proceed cleanly without blocking main reply
        }
      }

      const webSection = webBriefingText
        ? `\n\n=== SOURCES WEB EXTERNES (VEILLE COMPLÉMENTAIRE NON DOCTRINALE) ===\nUtilise ces informations factuelles externes UNIQUEMENT pour compléter ce qui manque dans la base interne validée, et indique explicitement qu'elles proviennent d'une source web externe :\n\n${webBriefingText}\n${webSources.slice(0, 5).map((s, i) => `[Web #${i + 1}] ${s.title || s.url} — ${s.url}`).join('\n')}`
        : '';

      const traceabilityAndCriticDirective = !isLiteraryExpert
        ? `\n\n=== RÈGLES AGENTIQUES OBLIGATOIRES (CAHIER DES CHARGES KEMAN AI) ===
1. **Priorité & Traçabilité** : Distingue clairement dans ta réponse ce qui vient de la **Base interne validée** de Studio RidiaLArt-Vision (mentionne les titres de fiches s'il y en a) et ce qui vient d'une **Source web externe** (ou indique qu'aucune fiche interne ne couvre ce point précis).
2. **Rôle critique proactif** : Termine systématiquement (sauf simple salutation triviale) par une courte section \`### Pistes d'amélioration\` évaluant :
   - la cohérence culturelle (ancrage sénégalais/africain authentique, zéro cliché),
   - la justesse du vocabulaire des 4 étapes (Observation, Esquisse, Synesthésie, Transposition numérique),
   - la lisibilité du montage (rythme, 9:16 ou 16:9, sous-titres).`
        : '';

      if (!isLiteraryExpert) {
        toolsInvoked.push('suggest_improvements');
      }

      const agentTrace = {
        ragSources,
        webSources: webSources.slice(0, 6),
        toolsInvoked,
        protocolStep: activeProtocolStep,
      };

      const systemInstruction = isLiteraryExpert
        ? `${LITERARY_POETRY_EXPERT_PROMPT}${knowledgeSection}${localDocumentsSection}

Texte actuellement dans l'éditeur de l'auteur :
---
${currentText || "(Éditeur vide pour l'instant)"}
---`
        : `${RIDIALART_DOCTRINE_PROMPT}${protocolStepDirective}${knowledgeSection}${localDocumentsSection}${webSection}${traceabilityAndCriticDirective}

Contexte actuel de l'éditeur :
---
${currentText || "(Aucun texte dans l'éditeur pour l'instant)"}
---`;

      const chatHistory = (messages || []).slice(0, -1).map((m: any) => {
        const parts: any[] = [{ text: m.content || "" }];
        if (m.attachment) {
          parts.push({
            inlineData: {
              mimeType: m.attachment.mimeType,
              data: m.attachment.data
            }
          });
        }
        return {
          role: m.role === 'user' ? 'user' : 'model',
          parts
        };
      });

      const lastParts: any[] = [{ text: lastMessageObj?.content || "Propose-moi une création littéraire inspirante." }];
      if (lastMessageObj?.attachment) {
        const attMime = String(lastMessageObj.attachment.mimeType || '');
        if (attMime.startsWith('audio/')) {
          lastParts.push({
            text: `[Audio de référence joint (${lastMessageObj.attachment.name || 'audio'}). Analyse avec précision la sonorité : timbre, attaque (percussive, pincée, frottée), résonance (calebasse, peau, bois de vène), tempo/polyrythmie, ambiance vocale/instrumentale éventuelle, et propose une transposition plastique synesthésique RidiaLArt-Vision. Commence ta réponse par une ligne « Titre suggéré : ... » court et descriptif afin de faciliter l'archivage si l'utilisateur souhaite sauvegarder cette analyse.]`
          });
        } else if (attMime.startsWith('image/') || attMime.startsWith('video/')) {
          lastParts.push({
            text: `[Média de référence joint (${lastMessageObj.attachment.name || 'média'}). Analyse fidèlement la posture, l'habillement traditionnel (tissus, coupe, broderies), l'organologie/proportions de l'instrument et la sonorité éventuelle (si vidéo sonore). Commence ou conclus par une ligne « Titre suggéré : ... » court et précis pour faciliter la mise en fiche.]`
          });
        }
        lastParts.push({
          inlineData: {
            mimeType: attMime,
            data: lastMessageObj.attachment.data
          }
        });
      }
      for (const refImg of matchedReferenceImages) {
        lastParts.push({
          text: `[Image de référence officielle de la base de connaissance — « ${refImg.title} » (${refImg.category}). Observe attentivement ses proportions, matériaux et détails visuels pour assurer la fidélité de ta réponse.]`
        });
        lastParts.push({
          inlineData: {
            mimeType: refImg.mimeType,
            data: refImg.data
          }
        });
      }

      const wantsStream = Boolean(req.body?.stream || req.query?.stream === 'true' || req.headers.accept?.includes('text/event-stream'));

      const chatModelsChain = isLiteraryExpert
        ? ["gemini-4-hydrogen", "gemini-3.1-flash-lite", "gemini-flash-latest"]
        : ["gemini-3.1-flash-lite", "gemini-flash-latest", "gemini-4-hydrogen"];
      let result;
      let lastChatError;

      const buildChatConfig = (modelName: string) => {
        if (modelName.startsWith("gemini-4-")) {
          return { systemInstruction };
        }
        return { systemInstruction, temperature: isLiteraryExpert ? 0.65 : 0.3 };
      };

      if (wantsStream) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.write(`data: ${JSON.stringify({ meta: agentTrace })}\n\n`);

        for (const m of chatModelsChain) {
          try {
            const chat = effectiveAi.chats.create({
              model: m,
              config: buildChatConfig(m),
              history: chatHistory,
            });

            const streamResult = await chat.sendMessageStream({ message: lastParts });
            for await (const chunk of streamResult) {
              if (chunk.text) {
                res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
              }
            }
            res.write(`data: [DONE]\n\n`);
            return res.end();
          } catch (e: any) {
            lastChatError = e;
            console.warn(`Streaming chat model ${m} error, trying fallback:`, e?.message);
          }
        }
        res.write(`data: ${JSON.stringify({ error: lastChatError?.message || "Erreur lors du streaming de la réponse" })}\n\n`);
        return res.end();
      }

      for (const m of chatModelsChain) {
        try {
          const chat = effectiveAi.chats.create({
            model: m,
            config: buildChatConfig(m),
            history: chatHistory,
          });

          result = await chat.sendMessage({ message: lastParts });
          if (result && result.text) break;
        } catch (e: any) {
          lastChatError = e;
          const eMsg = e?.message || "";
          if (eMsg.includes("API key not valid") || eMsg.includes("API_KEY_INVALID")) {
            return res.status(200).json({ 
              reply: "La clé API Gemini configurée semble invalide ou expirée. Veuillez vérifier votre clé API dans les Paramètres ⚙️ pour réactiver l'Agent IA." 
            });
          }
        }
      }

      if (!result || !result.text) {
        throw lastChatError || new Error("Tous les modèles Gemini ont épuisé leur quota disponible.");
      }

      res.json({ reply: result.text, agentTrace });
    } catch (err: any) {
      console.warn("AI Chat Warning:", err?.message || err);
      const errMsg = err.message || "";
      const isQuota = errMsg.includes("RESOURCE_EXHAUSTED") || errMsg.includes("quota") || err.status === 429;
      const isKeyError = errMsg.includes("API key") || errMsg.includes("API_KEY_INVALID") || errMsg.includes("PERMISSION_DENIED");

      let userFriendlyError = "Erreur lors de la communication avec l'agent IA.";
      if (isQuota) {
        userFriendlyError = "Le quota journalier gratuit de l'API Google Gemini est temporairement atteint. Vous pouvez renseigner votre propre clé API Gemini (gratuite sur aistudio.google.com) dans les Paramètres pour continuer immédiatement.";
      } else if (isKeyError) {
        userFriendlyError = "Clé API Gemini invalide ou manquante. Veuillez vérifier votre clé API dans les Paramètres.";
      }

      res.status(200).json({ 
        reply: userFriendlyError,
        isQuota: isQuota
      });
    }
  });

  // Storyteller & Google Flow Studio Agent Endpoint (Gemini Interactions API + JSON schema)
  app.post("/api/story-agent", async (req, res) => {
    try {
      const {
        instruction,
        currentTitle = "",
        currentText = "",
        language = "Français",
        moodLabel = "Berceuse & Flûte Peulh",
        voiceSignature = null,
        history = [],
      } = req.body || {};

      const cleanInstruction = String(instruction || "").trim();
      if (!cleanInstruction) {
        return res.status(400).json({ error: "Une consigne ou idée de conte est requise." });
      }

      const effectiveKey = extractEffectiveApiKey(req);
      if (!effectiveKey) {
        return res.status(401).json({
          error: "Clé API Gemini manquante. Veuillez configurer votre clé API dans les Paramètres ou Settings > Secrets.",
          isKeyError: true,
        });
      }

      const effectiveAi = getEffectiveAi(effectiveKey);

      const historySummary = Array.isArray(history)
        ? history
            .slice(-6)
            .map((h: any) => `${h.role === "user" ? "Auteur" : "Agent"}: ${String(h.content || "").slice(0, 400)}`)
            .join("\n")
        : "";

      const voiceStrategy =
        voiceSignature?.strategy === "voxart_instrumental_bed"
          ? "voxart_instrumental_bed"
          : "flow_voice_signature";
      const voiceSigLabel = String(voiceSignature?.label || "").trim();
      const voiceSigEn = String(voiceSignature?.signatureEn || "").trim();

      const voiceDirectiveBlock =
        voiceStrategy === "voxart_instrumental_bed"
          ? `=== STRATÉGIE D'HARMONISATION VOCALE : LIT INSTRUMENTAL PUR POUR VOIX VOXART ===
- L'auteur souhaite la même voix exacte à 100 % sur toutes ses productions en posant sa propre Voix Personnalisée VoxArt (${voiceSigLabel || "Voix Studio"}) par-dessus l'audio généré dans Flow Music.
- En conséquence, \`flowMusicPrompt\` DOIT demander à Google Flow Music une piste **100 % instrumentale acoustique** (purely acoustic instrumental chamber bed, solo instrumental performance only, wide open 300 Hz - 3.5 kHz vocal frequency pocket for external narrator voiceover), SANS voix générée par Flow Music, tout en détaillant le scénario du conte comme guide d'émotion et de dynamique.`
          : `=== STRATÉGIE D'HARMONISATION VOCALE : SIGNATURE VOCALE FIXE DANS FLOW MUSIC ===
- L'auteur veut harmoniser la voix directement générée par Google Flow Music sur toutes ses créations grâce à cette **Signature Vocale Fixe** :
  * Profil : ${voiceSigLabel || "Narrateur Griot RidiaLArt"}
  * Descriptif canonique à inclure mot pour mot dans \`flowMusicPrompt\` : \`Vocal Signature (Fixed Series Identity): ${voiceSigEn || "deep warm West African male griot narrator voice, close dry fireside studio mic presence, calm measured storytelling cadence (~112 WPM) with breathing pauses"}\`
- Tu DOIS placer cette ligne \`Vocal Signature (Fixed Series Identity): ...\` en tête du bloc musical de \`flowMusicPrompt\` afin que Google Flow Music conserve la même identité vocale d'un morceau à l'autre.`;

      const systemInstruction = `Tu es l'Agent Conteur & Réalisateur Sonore endogène du Studio RidiaLArt-Vision (VoxArt Studio / Keman AI).

=== DOCTRINE ENDOGÈNE OBLIGATOIRE (STUDIO RIDIALART-VISION) ===
1. LES 4 ÉTAPES CANONIQUES IMMUABLES :
   Si le conte ou l'utilisateur évoque la méthode, les fondations ou les étapes de RidiaLArt-Vision, il est STRICTEMENT INTERDIT d'inventer d'autres étapes. Tu dois respecter mot pour mot et dans l'ordre exact cette progression :
   - Étape 1 : **L'Observation & Patrimoine** (s'asseoir auprès des anciens et des artisans, écouter la facture réelle des instruments et des gestes).
   - Étape 2 : **L'Esquisse & Déconstruction abstraite** (épurer les rythmes, les lignes de force et les géométries tissées Manjak / Bogolan).
   - Étape 3 : **La Synesthésie & Polyrythmie plastique** (traduire le son, le timbre et le tempo en relief, matière et lumière : bois de vène, calebasse, cuir repoussé de Ngaye Mékhé, Bazin damassé indigo, ocre, bronze martelé).
   - Étape 4 : **La Transposition numérique & Montage** (transposer cette mémoire vivante dans l'atelier numérique souverain RidiaLArt-Vision et la voix de VoxArt).

2. ANCRAGE GÉOGRAPHIQUE, MATIÈRE & ORALITÉ SÉNÉGALAISE (ZÉRO CLICHÉ) :
   - Ancre le récit dans des lieux sénégalais précis et dignes : **Saint-Louis, Gorée, Dakar, Saly / Ngaparou, le Sine, le Ferlo ou la Casamance**, et des lumières authentiques (lumière rasante ocre du matin *Leweul*, crépuscule doré *Niarel*, nuit bleu cobalt et lanterne ambrée *Tarhis*).
   - Bannir les clichés panafricains vagues ("savane générique", "dunes génériques") ainsi que toute esthétique importée (aucun kintsugi japonais, aucun circuit imprimé dessiné sur le bois ou le tissu, aucun néon sci-fi).
   - Oralité de griot calibrée pour la voix off : phrases cadencées pour une lecture calme (108-118 mots/min), césures respiratoires explicites (\`[silence 1.5s]\` entre les grands tableaux ou étapes, \`[pause]\`, \`[respiration]\`), et 1 à 3 mots ou proverbes wolof authentiques bien orthographiés (*kémaan*, *xalam*, *mbubb*, *ñañeru*, *jamm*, *bambali*).

3. ORGANOLOGIE SÉNÉGALAISE AUTHENTIQUE :
   - Nommer uniquement nos vrais instruments selon l'atmosphère : **Kora (21 cordes sur calebasse)**, **Xalam (luth en pirogue)**, **Riti / Ñañeru (vièle monocorde peule mélancolique)**, **Balafon en bois de vène**, **Flûte peule (Tambin / Serndu)**, **Tama parlant** ou **Sabar**.

${voiceDirectiveBlock}

=== STRUCTURE DU CONTE & MIXAGE VOXART ===
4. Architecture en 4 temps dans \`vocalStructure\` :
   - **1. Ouverture / Accroche** : appel calme au coin du feu, intro musicale pure 4-6s puis entrée douce de la voix proche du micro.
   - **2. Développement / Tableaux** : mise en scène sensorielle (matières, lieux, instruments), ducking stable -11 dB à -13 dB.
   - **3. Cœur / Révélation** : point d'orgue intime (ou les 4 étapes canoniques s'il s'agit du studio), pauses de 1.5s avant chaque articulation.
   - **4. Chute / Résonance** : bénédiction ou morale apaisée, relâchement progressif et outro musicale 5-6s.

=== INSTRUCTIONS STRICTES POUR \`flowMusicPrompt\` (GOOGLE FLOW MUSIC) ===
5. Le champ \`flowMusicPrompt\` DOIT suivre ce format strict et optimisé pour éviter toute dérive pop/lounge ou batterie électronique dans Google Flow Music :
   - RÈGLE ANTI-DÉRIVE (100 % POSITIF) : Ne jamais écrire les mots "drums", "beat", "batterie", "pop", "lo-fi", "chill" ou "synth" même sous forme négative ("no drums" / "sans batterie"), car les générateurs musicaux y réagissent par inadvertance. Décrire uniquement des timbres acoustiques secs et chambristes.
   - BLOC A — DIRECTION MUSICALE STRICTE (en anglais précis pour Flow Music) :
     \`Style & Acoustic Direction: Dry intimate West African acoustic chamber storytelling underscore, 68-74 BPM. Strictly acoustic solo 21-string calabash kora plucked gently, sparse melancholic bowed riti fiddle, warm wooden balafon harmonic resonance, soft Tambin wooden flute breaths. Open-air courtyard evening acoustics, wide clear midrange space (300 Hz - 3.5 kHz) reserved for intimate spoken narrator voiceover.\` (adapter les 2-3 instruments selon la demande tout en restant 100 % acoustique sec).
   - BLOC B — IDENTITÉ VOCALE & STRUCTURE TEMPORELLE :
     Intégrer selon le mode soit la ligne \`Vocal Signature (Fixed Series Identity): ...\` soit la consigne \`Purely Acoustic Instrumental Bed (for VoxArt external voiceover)\`, suivie de \`[Intro - 6s gentle solo acoustic kora & tambin breath]\`, les transitions de pauses instrumentales, et \`[Outro - 6s warm acoustic kora fade out]\`.
   - BLOC C — TEXTE COMPLET DU CONTE INTÉGRÉ :
     Inclure l'intégralité du texte \`storyText\` (comme narration guidée si mode voix Flow, ou comme canevas émotionnel instrumental si mode lit pur) avec balises scéniques sobres.

6. Détection d'action :
   - Créer/adapter un conte : \`action = "create_story"\`.
   - Sauvegarder dans le livre : \`action = "save_to_book"\` (conserve/mets à jour \`storyTitle\` et \`storyText\`).
   - "envoi vers gf" / "google flow" / "flow music" : \`action = "send_to_gf"\`.
   - Les deux : \`action = "save_and_send_gf"\`.
   - Ajustement prompt/mix seul : \`action = "update_prompt"\`.
   - Question libre : \`action = "chat"\`.
   - Si un texte existe déjà (\`currentText\`) et que l'utilisateur demande uniquement "envoi vers gf" ou "sauvegarde dans le livre", préserve intégralement son texte sans le tronquer (tu peux seulement corriger d'éventuels écarts doctrinaux si demandé).`;

      const userPrompt = [
        `Langue souhaitée : ${language}`,
        `Ambiance musicale actuelle : ${moodLabel}`,
        voiceSigLabel ? `Profil vocal sélectionné : ${voiceSigLabel} (stratégie : ${voiceStrategy})` : "",
        currentTitle ? `Titre actuel ouvert dans le livre : "${currentTitle}"` : "Aucun titre ouvert actuellement.",
        currentText ? `Texte actuel dans le livre :\n"""\n${String(currentText).slice(0, 3500)}\n"""` : "Le texte actuel est vide.",
        historySummary ? `Historique récent :\n${historySummary}` : "",
        `Consigne de l'auteur : "${cleanInstruction}"`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const interaction = await effectiveAi.interactions.create({
        model: "gemini-helium",
        input: userPrompt,
        system_instruction: systemInstruction,
        generation_config: {
          temperature: 0.35,
        },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              assistantMessage: {
                type: "string",
                description: "Réponse concise et claire de l'agent en français expliquant ce qu'il a créé, aligné sur RidiaLArt-Vision, ou préparé pour Google Flow Music.",
              },
              action: {
                type: "string",
                description: "Une valeur parmi : create_story, save_to_book, send_to_gf, save_and_send_gf, update_prompt, chat",
              },
              storyTitle: {
                type: "string",
                description: "Titre poétique du conte (court et évocateur, ancré au Sénégal).",
              },
              storyText: {
                type: "string",
                description: "Texte complet du conte conforme à la doctrine RidiaLArt-Vision (4 étapes exactes Observation -> Esquisse -> Synesthésie -> Transposition si évoquées), ancré dans la matérialité sénégalaise, avec [silence 1.5s], [pause] et [respiration] pour voix off posée.",
              },
              vocalStructure: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    section: { type: "string", description: "Nom de l'étape narrative (ex: 1. Ouverture du Conte)" },
                    tone: { type: "string", description: "Intonation et présence vocale (ex: Voix proche, grave et posée de griot)" },
                    cue: { type: "string", description: "Indication de débit et pauses (ex: 110 mots/min · silence 1.5s avant la révélation)" },
                    duckingNote: { type: "string", description: "Action du ducking et du lit acoustique (ex: Intro 5s puis baisse -12 dB sous la voix)" },
                    text: { type: "string", description: "Extrait correspondant du conte" },
                  },
                  required: ["section", "tone", "cue", "duckingNote", "text"],
                },
              },
              flowMusicPrompt: {
                type: "string",
                description: "Prompt strict prêt pour Google Flow Music incluant l'identité vocale harmonisée (ou le mode lit instrumental pur VoxArt), l'acoustique sèche 100 % positive en anglais, la structure intro/pauses/ducking/outro et le texte complet du conte.",
              },
              recommendedBpm: {
                type: "number",
                description: "Tempo lent conseillé entre 66 et 82 BPM pour un conte.",
              },
              recommendedDuckingDb: {
                type: "number",
                description: "Atténuation recommandée du fond musical en dB négatifs (ex: -12).",
              },
            },
            required: [
              "assistantMessage",
              "action",
              "storyTitle",
              "storyText",
              "vocalStructure",
              "flowMusicPrompt",
              "recommendedBpm",
              "recommendedDuckingDb",
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        throw new Error("Réponse vide reçue du modèle Gemini.");
      }

      const parsed = JSON.parse(rawJson);
      // Garde-fou : s'assurer que la Signature Vocale Fixe et le texte complet du conte sont bien présents dans flowMusicPrompt
      if (parsed && typeof parsed.flowMusicPrompt === "string") {
        let finalFlow = parsed.flowMusicPrompt.trim();
        if (voiceStrategy === "flow_voice_signature" && voiceSigEn && !finalFlow.includes("Vocal Signature")) {
          finalFlow = `Vocal Signature (Fixed Series Identity): ${voiceSigEn}\n${finalFlow}`;
        }
        if (typeof parsed.storyText === "string" && parsed.storyText.trim().length > 40) {
          const snippetCheck = parsed.storyText.trim().slice(0, 35);
          if (!finalFlow.includes(snippetCheck)) {
            finalFlow = `${finalFlow}\n\n[Conte narré — Voix grave proche du micro, fond acoustique discret]\n${parsed.storyText.trim()}\n\n[Outro — 6s warm acoustic kora & tambin fade out]`;
          }
        }
        parsed.flowMusicPrompt = finalFlow;
      }
      return res.json(parsed);
    } catch (err: any) {
      const msg = String(err?.message || err || "");
      const status = Number(err?.status) || 500;
      console.warn("Story Agent Error:", msg);

      if (msg.includes("API_KEY_INVALID") || msg.includes("API key not valid") || status === 400 || status === 403) {
        return res.status(status === 403 ? 403 : 400).json({
          error: "Clé API Gemini invalide ou refusée. Vérifiez votre clé dans Settings > Secrets ou les Paramètres.",
          isKeyError: true,
        });
      }
      if (msg.includes("RESOURCE_EXHAUSTED") || status === 429) {
        return res.status(429).json({
          error: "Quota Gemini temporairement atteint (429). Réessayez dans un instant ou utilisez une clé avec facturation dans Settings > Secrets.",
          isQuota: true,
        });
      }
      return res.status(500).json({
        error: msg || "Erreur lors de l'exécution de l'Agent Conteur.",
      });
    }
  });



  // Transcribe audio/video endpoint with 100MB video/audio support
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });
  app.post("/api/transcribe", upload.single("file"), async (req, res) => {
    console.log("Transcribe request received");
    const fs = (await import('fs')).default;
    const path = (await import('path')).default;
    const ffmpeg = await getConfiguredFfmpeg();
    const os = (await import('os')).default;
    
    const file = req.file;
    const ext = file ? (path.extname(file.originalname || '') || (file.mimetype?.includes('webm') ? '.webm' : file.mimetype?.includes('wav') ? '.wav' : file.mimetype?.includes('mp4') ? '.mp4' : file.mimetype?.includes('mpeg') ? '.mp3' : '.bin')) : '.bin';
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    let tempInputPath = path.join(os.tmpdir(), `input-${stamp}${ext}`);
    let tempOutputPath = path.join(os.tmpdir(), `output-${stamp}.mp3`);

    try {
      console.log("File uploaded:", file ? `${file.originalname} (${(file.size / (1024 * 1024)).toFixed(2)} MB, type: ${file.mimetype})` : "No file");
      
      if (!file) return res.status(400).json({ error: "Aucun fichier téléversé" });

      const isAlreadyCompactMp3 =
        (ext.toLowerCase() === '.mp3' || (file.mimetype || '').toLowerCase().includes('mpeg')) &&
        file.size > 0 &&
        file.size <= 14 * 1024 * 1024;

      let audioBuffer: Buffer;
      const bodyDuration = Number(req.body?.durationSec);
      let audioDurationSec = Number.isFinite(bodyDuration) && bodyDuration > 0 ? bodyDuration : 0;
      if (isAlreadyCompactMp3) {
        audioBuffer = file.buffer;
      } else {
        fs.writeFileSync(tempInputPath, file.buffer);

        // Probe streams first so silent videos return a clear actionable error
        const probeData: any = await new Promise((resolve) => {
          ffmpeg.ffprobe(tempInputPath, (err, metadata) => {
            if (err) resolve(null);
            else resolve(metadata);
          });
        });
        const probedDur = Number(probeData?.format?.duration);
        if (Number.isFinite(probedDur) && probedDur > 0) {
          audioDurationSec = probedDur;
        }
        const hasAudioStream = Array.isArray(probeData?.streams)
          ? probeData.streams.some((s: any) => s.codec_type === 'audio')
          : true;
        if (!hasAudioStream) {
          return res.status(400).json({
            error: "Cette vidéo ne contient aucune piste audio exploitable. Enregistrez ou posez une voix off, ou générez les sous-titres directement depuis votre script."
          });
        }

        // Pre-process audio or video file: extract audio stream into lightweight mono MP3 for transcription
        await new Promise<void>((resolve, reject) => {
          ffmpeg(tempInputPath)
            .noVideo()
            .toFormat('mp3')
            .audioChannels(1)
            .audioBitrate('64k')
            .audioFrequency(16000)
            .on('end', () => resolve())
            .on('error', (err) => {
              console.warn("FFmpeg optimized conversion failed, trying standard fallback:", err.message);
              ffmpeg(tempInputPath)
                .toFormat('mp3')
                .audioChannels(1)
                .audioBitrate('64k')
                .on('end', () => resolve())
                .on('error', reject)
                .save(tempOutputPath);
            })
            .save(tempOutputPath);
        });

        audioBuffer = fs.readFileSync(tempOutputPath);
        if (audioBuffer.length > 14 * 1024 * 1024) {
          const compactPath = path.join(os.tmpdir(), `output-compact-${stamp}.mp3`);
          try {
            await new Promise<void>((resolve, reject) => {
              ffmpeg(tempOutputPath)
                .toFormat('mp3')
                .audioChannels(1)
                .audioBitrate('32k')
                .audioFrequency(16000)
                .on('end', () => resolve())
                .on('error', reject)
                .save(compactPath);
            });
            audioBuffer = fs.readFileSync(compactPath);
          } finally {
            if (fs.existsSync(compactPath)) fs.unlinkSync(compactPath);
          }
        }
      }

      const effectiveKey = extractEffectiveApiKey(req);
      if (!effectiveKey) return res.status(401).json({ error: "Clé API invalide ou absente" });

      const effectiveAi = getEffectiveAi(effectiveKey);
      const serverEnvKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
      const canFallbackToServerEnv = !!(serverEnvKey && isValidGeminiKey(serverEnvKey) && effectiveKey !== serverEnvKey);

      const durationLine =
        audioDurationSec > 0
          ? `Durée totale de l'enregistrement : ${audioDurationSec.toFixed(1)} secondes — écoute et transcris TOUTE la piste du début jusqu'à ${audioDurationSec.toFixed(1)}s.`
          : "Écoute et transcris TOUTE la piste audio du début jusqu'à la toute fin sans rien couper.";

      const transcriptionPrompt = `Tu es un transcripteur professionnel multilingue spécialisé dans le sous-titrage vidéo synchronisé (Français, Wolof sénégalais, Anglais, Arabe, Pulaar, Sérère, Mandingue et mélanges bilingues / code-switching).
${durationLine}
RÈGLE CRUCIALE : Ne t'arrête JAMAIS après une salutation d'ouverture (comme « Assalamou aleykoum » ou « Bonjour »). Transcris fidèlement CHAQUE mot prononcé jusqu'à la fin de l'audio, même en wolof pur ou mélangé avec du français (ex : orthographe wolof lisible avec accents ë, ñ, é, à, etc., et mots français conservés tels quels).

Structure OBLIGATOIRE de ta réponse :
[TRANSCRIPTION_BRUTE]
<Insère ici la transcription intégrale continue du début à la fin, avec ponctuation et orthographe soignées.>

### SRT ###
1
00:00:00,000 --> 00:00:03,500
<Texte premier sous-titre>

2
00:00:03,500 --> 00:00:06,800
<Texte deuxième sous-titre>

RÈGLES SRT STRICTES :
1. Les sous-titres doivent couvrir toute la parole de l'audio en segments courts et naturels de 2 à 5 secondes (1 à 2 lignes concises par sous-titre).
2. Respecte scrupuleusement la syntaxe SubRip (.srt) :
   - Index numérique séquentiel (1, 2, 3...)
   - Ligne d'horodatage au format exact : 00:00:00,000 --> 00:00:03,500
   - Ligne(s) de texte du sous-titre
   - Ligne vide de séparation entre chaque bloc
3. Sois le plus précis possible sur les timecodes par rapport au timing réel de la voix dans l'audio.
4. Ne mets aucun texte explicatif ni traduction en dehors de ces deux blocs.`;

      // Multimodal Flash models preserve Wolof/code-switching and follow SRT structure;
      // gemini-3.5-transcribe is kept as fallback only because it omits SRT formatting and often stops early on Wolof.
      const transcribeModelsChain = ["gemini-3.5-flash-lite", "gemini-helium", "gemini-3.8-flash", "gemini-3.5-transcribe"];
      let bestText = "";
      let lastErr;

      const runTranscribeWithClient = async (client: GoogleGenAI, m: string) =>
        client.models.generateContent({
          model: m,
          contents: [
            {
              role: "user",
              parts: [
                { text: transcriptionPrompt },
                {
                  inlineData: {
                    mimeType: "audio/mp3",
                    data: audioBuffer.toString("base64")
                  }
                }
              ]
            }
          ]
        });

      for (const m of transcribeModelsChain) {
        try {
          let result;
          try {
            result = await runTranscribeWithClient(effectiveAi, m);
          } catch (innerErr: any) {
            const innerMsg = innerErr?.message || String(innerErr || "");
            const isBadKey = innerMsg.includes("API key not valid") || innerMsg.includes("API_KEY_INVALID");
            if (isBadKey && canFallbackToServerEnv) {
              result = await runTranscribeWithClient(serverAi, m);
            } else {
              throw innerErr;
            }
          }
          const candidateText = (result?.text || "").trim();
          if (!candidateText) continue;

          if (candidateText.length > bestText.length) {
            bestText = candidateText;
          }

          const hasSrtFormat = candidateText.includes("### SRT ###") || candidateText.includes("-->");
          const plainWords = candidateText
            .replace(/\[TRANSCRIPTION_BRUTE\]|### SRT ###/g, " ")
            .replace(/\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/g, " ")
            .trim()
            .split(/\s+/)
            .filter(Boolean).length;

          const seemsTooShortForDuration = audioDurationSec >= 4 && plainWords < 4;
          if (hasSrtFormat && !seemsTooShortForDuration) {
            bestText = candidateText;
            break;
          }
          console.warn(
            `Transcription model ${m} returned incomplete/non-SRT result (len=${candidateText.length}, words=${plainWords}, hasSrt=${hasSrtFormat}), trying next model...`
          );
        } catch (e: any) {
          lastErr = e;
          console.warn(`Transcription error with model ${m}:`, e?.message || e);
        }
      }

      if (!bestText) {
        throw lastErr || new Error("Erreur de transcription via Gemini");
      }

      res.json({ transcription: bestText });
    } catch (err: any) {
      console.error("Transcription error:", err);
      const msg = err?.message || "";
      if (err?.status === 429 || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota")) {
        return res.status(429).json({ error: "Quota Gemini temporairement atteint pour la transcription. Réessayez dans un instant." });
      }
      if (msg.includes("API_KEY_INVALID") || msg.includes("API key not valid") || msg.includes("PERMISSION_DENIED")) {
        return res.status(401).json({ error: "Clé API Gemini invalide ou expirée. Vérifiez vos Réglages." });
      }
      res.status(500).json({ error: "Erreur lors de la transcription du fichier audio/vidéo" });
    } finally {
      if (fs.existsSync(tempInputPath)) fs.unlinkSync(tempInputPath);
      if (fs.existsSync(tempOutputPath)) fs.unlinkSync(tempOutputPath);
    }
  });

  // Translate synchronized subtitle segments (preserving exact count & timecodes) and/or full script text
  app.post("/api/translate-subtitles", async (req, res) => {
    try {
      const {
        targetLanguage = 'Français',
        segments: inputSegments,
        rawText: inputRawText = '',
      } = req.body || {};

      const cleanTargetLang = String(targetLanguage || '').trim();
      if (!cleanTargetLang) {
        return res.status(400).json({ error: "Langue cible manquante." });
      }

      const validSegments: Array<{ start: number; end: number; text: string }> = Array.isArray(inputSegments)
        ? inputSegments
            .filter((s: any) => s && typeof s.text === 'string' && s.text.trim().length > 0)
            .map((s: any) => ({
              start: Number(s.start) || 0,
              end: Number(s.end) || 0,
              text: String(s.text).replace(/\r?\n/g, ' ').trim(),
            }))
        : [];
      const cleanRawText = String(inputRawText || '').trim();

      if (validSegments.length === 0 && !cleanRawText) {
        return res.status(400).json({ error: "Aucun sous-titre ni texte à traduire." });
      }

      const effectiveKey = extractEffectiveApiKey(req);
      if (!effectiveKey) {
        return res.status(401).json({ error: "Clé API invalide ou absente" });
      }

      const effectiveAi = getEffectiveAi(effectiveKey);
      const serverEnvKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
      const canFallbackToServerEnv = !!(serverEnvKey && isValidGeminiKey(serverEnvKey) && effectiveKey !== serverEnvKey);

      const languageGuidance =
        cleanTargetLang.toLowerCase().includes('wolof')
          ? "Traduis en wolof sénégalais naturel et fluide (avec orthographe lisible : ë, ñ, é, à, etc.). Évite le mot-à-mot rigide."
          : `Traduis en ${cleanTargetLang} naturel, idiomatique et fidèle au sens, au ton et à la durée de chaque phrase pour un doublage vidéo et des sous-titres fluides.`;

      const systemInstruction =
        validSegments.length > 0
          ? `Tu es un traducteur professionnel de sous-titres et doublage vidéo (Français, Wolof sénégalais, Anglais, Espagnol, Arabe, Pulaar, Sérère, Mandingue).
${languageGuidance}
RÈGLES STRICTES :
1. Retourne EXACTEMENT ${validSegments.length} éléments dans "translatedSegments", dans le même ordre que les segments reçus.
2. Chaque sous-titre traduit doit être concis, lisible à l'écran et adapté au rythme de la phrase originale.
3. "translatedText" contient la traduction continue et fluide de l'ensemble du texte.
4. N'ajoute ni commentaire, ni numérotation, ni note entre parenthèses.`
          : `Tu es un traducteur professionnel de voix off et scripts vidéo (Français, Wolof sénégalais, Anglais, Espagnol, Arabe, Pulaar, Sérère, Mandingue).
${languageGuidance}
Retourne uniquement la traduction fluide dans "translatedText" (sans commentaire) et un tableau vide pour "translatedSegments".`;

      const userPayload =
        validSegments.length > 0
          ? `Segments à traduire vers "${cleanTargetLang}" (${validSegments.length} segments exacts) :\n${JSON.stringify(
              validSegments.map((s, i) => ({ index: i + 1, text: s.text })),
              null,
              2
            )}`
          : `Texte à traduire vers "${cleanTargetLang}" :\n${cleanRawText}`;

      const translateSchema = {
        type: "object",
        properties: {
          translatedText: {
            type: "string",
            description: "Full continuous translation matching the target language.",
          },
          translatedSegments: {
            type: "array",
            items: { type: "string" },
            description: "Exact 1-to-1 translated subtitle lines preserving input order and count.",
          },
        },
        required: ["translatedText", "translatedSegments"],
      };

      const modelsChain = ["gemini-3.5-flash-lite", "gemini-helium"];
      let parsed: { translatedText: string; translatedSegments: string[] } | null = null;
      let lastErr: any = null;

      const runTranslate = async (client: GoogleGenAI, modelName: string) =>
        client.interactions.create({
          model: modelName,
          system_instruction: systemInstruction,
          input: userPayload,
          store: false,
          generation_config: {
            thinking_level: modelName === "gemini-3.5-flash-lite" ? "minimal" : "low",
          },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: translateSchema,
          },
        });

      for (const m of modelsChain) {
        try {
          let interaction;
          try {
            interaction = await runTranslate(effectiveAi, m);
          } catch (innerErr: any) {
            const innerMsg = innerErr?.message || String(innerErr || "");
            const isBadKey = innerMsg.includes("API key not valid") || innerMsg.includes("API_KEY_INVALID");
            if (isBadKey && canFallbackToServerEnv) {
              interaction = await runTranslate(serverAi, m);
            } else {
              throw innerErr;
            }
          }

          const rawJson = (interaction?.output_text || "").trim();
          if (!rawJson) continue;
          const candidate = JSON.parse(rawJson);
          const candidateText = typeof candidate?.translatedText === "string" ? candidate.translatedText.trim() : "";
          const candidateSegs: string[] = Array.isArray(candidate?.translatedSegments)
            ? candidate.translatedSegments.map((x: any) => String(x || "").trim())
            : [];

          if (validSegments.length > 0 && candidateSegs.length === validSegments.length) {
            parsed = {
              translatedText: candidateText || candidateSegs.join(" "),
              translatedSegments: candidateSegs,
            };
            break;
          }
          if (validSegments.length === 0 && candidateText) {
            parsed = {
              translatedText: candidateText,
              translatedSegments: [],
            };
            break;
          }
          if (!parsed && (candidateText || candidateSegs.length > 0)) {
            parsed = {
              translatedText: candidateText || candidateSegs.join(" "),
              translatedSegments: candidateSegs,
            };
          }
        } catch (e: any) {
          lastErr = e;
          console.warn(`Translation error with model ${m}:`, e?.message || e);
        }
      }

      if (!parsed || (!parsed.translatedText && parsed.translatedSegments.length === 0)) {
        throw lastErr || new Error("La traduction n'a retourné aucun résultat.");
      }

      const translatedSegmentsOut = validSegments.map((seg, idx) => ({
        start: seg.start,
        end: seg.end,
        text: parsed!.translatedSegments[idx] || seg.text,
      }));

      return res.json({
        targetLanguage: cleanTargetLang,
        translatedText:
          parsed.translatedText || translatedSegmentsOut.map((s) => s.text).join(" "),
        translatedSegments: translatedSegmentsOut,
      });
    } catch (err: any) {
      console.error("Translate subtitles error:", err);
      const msg = err?.message || "";
      if (err?.status === 429 || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota")) {
        return res.status(429).json({
          error: "Quota Gemini temporairement atteint pour la traduction. Réessayez dans un instant.",
        });
      }
      if (msg.includes("API_KEY_INVALID") || msg.includes("API key not valid") || msg.includes("PERMISSION_DENIED")) {
        return res.status(401).json({
          error: "Clé API Gemini invalide ou expirée. Vérifiez vos Réglages.",
        });
      }
      return res.status(500).json({
        error: "Erreur lors de la traduction des sous-titres.",
      });
    }
  });

  // Analyze imported video visually (client-extracted keyframes JSON OR small multipart video) and generate a synchronized voiceover script (SRT)
  app.post("/api/analyze-video-script", upload.single("file"), async (req, res) => {
    const fs = (await import("fs")).default;
    const path = (await import("path")).default;
    const os = (await import("os")).default;

    const file = req.file;
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ext = file
      ? path.extname(file.originalname || "") ||
        (file.mimetype?.includes("webm") ? ".webm" : ".mp4")
      : ".mp4";
    const tempDir = path.join(os.tmpdir(), `video-analyze-${stamp}`);
    const tempInputPath = path.join(tempDir, `source${ext}`);

    const formatSrtTime = (sec: number): string => {
      const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
      const hrs = Math.floor(safe / 3600);
      const mins = Math.floor((safe % 3600) / 60);
      const secs = Math.floor(safe % 60);
      const ms = Math.round((safe - Math.floor(safe)) * 1000);
      const clampedMs = Math.min(999, Math.max(0, ms));
      return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(clampedMs).padStart(3, "0")}`;
    };

    const formatLabelTime = (sec: number): string => {
      const safe = Math.max(0, Math.round(sec));
      const m = Math.floor(safe / 60);
      const s = safe % 60;
      return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    };

    try {
      const effectiveKey = extractEffectiveApiKey(req);
      if (!effectiveKey) {
        return res.status(401).json({ error: "Clé API Gemini invalide ou absente." });
      }

      const targetLanguage = String(req.body?.language || "Français").trim() || "Français";
      const targetTone = String(req.body?.tone || "Narratif & Cinématographique").trim() || "Narratif & Cinématographique";
      const userInstructions = String(req.body?.instructions || "").trim().slice(0, 600);
      const hintDuration = Number(req.body?.durationSec);

      let durationSec = Number.isFinite(hintDuration) && hintDuration > 0 ? Math.max(1, hintDuration) : 15;
      const extractedFrames: Array<{ tSec: number; base64: string }> = [];

      // Fast path: lightweight JPEG keyframes already extracted in the browser (works for any video size, avoids HTTP 413)
      const incomingFrames = Array.isArray(req.body?.frames) ? req.body.frames : null;
      if (incomingFrames && incomingFrames.length > 0) {
        for (const f of incomingFrames.slice(0, 16)) {
          const rawB64 = typeof f?.base64 === "string" ? f.base64.trim() : "";
          const cleanB64 = rawB64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
          if (!cleanB64 || cleanB64.length > 2_500_000) continue;
          const tVal = Number(f?.tSec);
          extractedFrames.push({
            tSec: Number.isFinite(tVal) && tVal >= 0 ? tVal : 0,
            base64: cleanB64,
          });
        }
        extractedFrames.sort((a, b) => a.tSec - b.tSec);
        if (extractedFrames.length > 0 && !(Number.isFinite(hintDuration) && hintDuration > 0)) {
          durationSec = Math.max(2, extractedFrames[extractedFrames.length - 1].tSec + 1.5);
        }
      } else {
        if (!file) {
          return res.status(400).json({ error: "Aucune vidéo ni image clé reçue pour l'analyse." });
        }
        const ffmpeg = await getConfiguredFfmpeg();
        fs.mkdirSync(tempDir, { recursive: true });
        fs.writeFileSync(tempInputPath, file.buffer);

        // Probe exact video duration and stream info
        const probeData: any = await new Promise((resolve) => {
          ffmpeg.ffprobe(tempInputPath, (err, metadata) => {
            if (err) resolve(null);
            else resolve(metadata);
          });
        });

        const hasVideoStream = Array.isArray(probeData?.streams)
          ? probeData.streams.some((s: any) => s.codec_type === "video")
          : true;
        if (!hasVideoStream) {
          return res.status(400).json({
            error: "Le fichier importé ne contient pas de flux vidéo à analyser.",
          });
        }

        const probedDur = Number(probeData?.format?.duration);
        if (Number.isFinite(probedDur) && probedDur > 0) {
          durationSec = Math.max(1, probedDur);
        }

        // Adaptive evenly-spaced keyframe sampling (4 to 14 frames)
        const frameCount = Math.max(4, Math.min(14, Math.round(durationSec / 2.5) + 1));
        const timestamps: number[] = [];
        for (let i = 0; i < frameCount; i++) {
          const rawT =
            frameCount === 1
              ? durationSec * 0.2
              : (i / (frameCount - 1)) * Math.max(0.2, durationSec - 0.15);
          timestamps.push(Number(rawT.toFixed(2)));
        }

        for (let i = 0; i < timestamps.length; i++) {
          const tSec = timestamps[i];
          const frameFile = path.join(tempDir, `frame-${String(i).padStart(2, "0")}.jpg`);
          try {
            await new Promise<void>((resolve, reject) => {
              ffmpeg(tempInputPath)
                .seekInput(Math.max(0, tSec))
                .frames(1)
                .outputOptions(["-vf", "scale='min(512,iw)':-2", "-q:v", "6"])
                .on("end", () => resolve())
                .on("error", reject)
                .save(frameFile);
            });
            if (fs.existsSync(frameFile)) {
              const buf = fs.readFileSync(frameFile);
              if (buf.length > 0) {
                extractedFrames.push({ tSec, base64: buf.toString("base64") });
              }
            }
          } catch (frameErr: any) {
            console.warn(`Skipping frame at ${tSec}s:`, frameErr?.message || frameErr);
          }
        }
      }

      if (extractedFrames.length === 0) {
        return res.status(500).json({
          error: "Impossible d'extraire des images de cette vidéo pour l'analyse visuelle.",
        });
      }

      const effectiveAi = getEffectiveAi(effectiveKey);
      const serverEnvKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim();
      const canFallbackToServerEnv = !!(
        serverEnvKey &&
        isValidGeminiKey(serverEnvKey) &&
        effectiveKey !== serverEnvKey
      );

      const languageGuidance = targetLanguage.toLowerCase().includes("wolof")
        ? "Écris en wolof sénégalais naturel et fluide (orthographe claire : ë, ñ, é, à, etc.) ; si le mode est bilingue, intègre naturellement les formules wolof et françaises."
        : `Écris dans un ${targetLanguage} naturel, oral, fluide et incarné.`;

      const systemInstruction = `Tu es un directeur artistique, scénariste et réalisateur voix off spécialisé en montage vidéo court et documentaire (dont le patrimoine et la création contemporaine sénégalaise/africaine lorsque les images s'y prêtent).
Analyse attentivement la séquence d'images horodatées extraites de la vidéo (durée totale : ${durationSec.toFixed(1)} secondes).
Rédige un script de voix off parfaitement synchronisé avec ce qui apparaît à l'écran à chaque instant.

Paramètres demandés :
- Langue : ${targetLanguage} (${languageGuidance})
- Ton / Style : ${targetTone}
${userInstructions ? `- Consigne de l'auteur : ${userInstructions}` : ""}

RÈGLES STRICTES :
1. Décris et raconte ce qui correspond réellement aux images visibles (lieux, actions, objets, expressions, ambiance, transitions) sans inventer d'éléments absents.
2. Découpe le script en segments chronologiques NON chevauchants qui couvrent harmonieusement de 0.0 à ${durationSec.toFixed(1)} secondes.
3. Adapte la longueur de chaque phrase au temps disponible (environ 2,2 à 2,6 mots par seconde maximum) pour que la voix off se cale confortablement sur chaque plan.
4. N'inclus AUCUN crochet [pause], AUCUNE parenthèse d'indication, AUCUN astérisque ni emoji dans le champ "text" : chaque "text" doit être directement prêt à être lu par une voix de synthèse et affiché en sous-titres.
5. "visualNote" contient une brève note descriptive en français (1 ligne max) de ce qu'on voit sur le plan.
6. "title" est un titre court accrocheur (max 60 caractères) et "summary" résume la vidéo en 1 phrase.`;

      const schema = {
        type: "object",
        properties: {
          title: { type: "string" },
          summary: { type: "string" },
          segments: {
            type: "array",
            items: {
              type: "object",
              properties: {
                startSec: { type: "number" },
                endSec: { type: "number" },
                visualNote: { type: "string" },
                text: { type: "string" },
              },
              required: ["startSec", "endSec", "visualNote", "text"],
            },
          },
        },
        required: ["title", "summary", "segments"],
      };

      const inputBlocks: any[] = [
        {
          type: "text",
          text: `Voici ${extractedFrames.length} images clés extraites chronologiquement d'une vidéo de ${durationSec.toFixed(1)} secondes. Génère le script de voix off synchronisé.`,
        },
      ];
      for (const fr of extractedFrames) {
        inputBlocks.push({
          type: "text",
          text: `[Plan à ${formatLabelTime(fr.tSec)} — t=${fr.tSec.toFixed(1)}s]`,
        });
        inputBlocks.push({
          type: "image",
          mime_type: "image/jpeg",
          data: fr.base64,
        });
      }

      const modelsChain = ["gemini-3.5-flash-lite", "gemini-helium"];
      let parsed: {
        title: string;
        summary: string;
        segments: Array<{ startSec: number; endSec: number; visualNote: string; text: string }>;
      } | null = null;
      let lastErr: any = null;

      const runAnalyze = async (client: GoogleGenAI, modelName: string) =>
        client.interactions.create({
          model: modelName,
          system_instruction: systemInstruction,
          input: inputBlocks,
          store: false,
          generation_config: {
            thinking_level: modelName === "gemini-3.5-flash-lite" ? "minimal" : "low",
          },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema,
          },
        });

      for (const m of modelsChain) {
        try {
          let interaction;
          try {
            interaction = await runAnalyze(effectiveAi, m);
          } catch (innerErr: any) {
            const innerMsg = innerErr?.message || String(innerErr || "");
            const isBadKey = innerMsg.includes("API key not valid") || innerMsg.includes("API_KEY_INVALID");
            if (isBadKey && canFallbackToServerEnv) {
              interaction = await runAnalyze(serverAi, m);
            } else {
              throw innerErr;
            }
          }
          const rawJson = (interaction?.output_text || "").trim();
          if (!rawJson) continue;
          const candidate = JSON.parse(rawJson);
          if (Array.isArray(candidate?.segments) && candidate.segments.length > 0) {
            parsed = {
              title: String(candidate.title || "Script voix off vidéo").trim(),
              summary: String(candidate.summary || "").trim(),
              segments: candidate.segments,
            };
            break;
          }
        } catch (e: any) {
          lastErr = e;
          console.warn(`Video script analysis failed with model ${m}:`, e?.message || e);
        }
      }

      if (!parsed || parsed.segments.length === 0) {
        throw lastErr || new Error("Aucun script synchronisé n'a été généré.");
      }

      // Normalize, sort, clamp to [0, durationSec], prevent overlaps, and sanitize spoken text
      const normalized = parsed.segments
        .map((s) => ({
          start: Math.max(0, Math.min(durationSec - 0.1, Number(s.startSec) || 0)),
          end: Math.max(0.2, Math.min(durationSec, Number(s.endSec) || durationSec)),
          visualNote: String(s.visualNote || "").trim(),
          text: cleanTextForSpeech(String(s.text || "").replace(/\r?\n/g, " ").trim()),
        }))
        .filter((s) => s.text.length > 0)
        .sort((a, b) => a.start - b.start);

      const cleanSegments: Array<{ start: number; end: number; visualNote: string; text: string }> = [];
      let prevEnd = 0;
      for (let i = 0; i < normalized.length; i++) {
        const cur = normalized[i];
        const start = Number(Math.max(prevEnd, cur.start).toFixed(2));
        if (start >= durationSec - 0.25) continue;
        const fallbackEnd = Math.min(durationSec, start + 2.5);
        const rawEnd = cur.end > start + 0.3 ? cur.end : fallbackEnd;
        const end = Number(Math.min(durationSec, Math.max(start + 0.25, rawEnd)).toFixed(2));
        cleanSegments.push({ start, end, visualNote: cur.visualNote, text: cur.text });
        prevEnd = end;
      }

      if (cleanSegments.length === 0) {
        throw new Error("Les segments générés étaient vides après nettoyage.");
      }

      const rawText = cleanSegments.map((s) => s.text).join(" ");
      const srtContent = cleanSegments
        .map(
          (s, idx) =>
            `${idx + 1}\n${formatSrtTime(s.start)} --> ${formatSrtTime(s.end)}\n${s.text}`
        )
        .join("\n\n");

      return res.json({
        title: parsed.title,
        summary: parsed.summary,
        durationSec: Number(durationSec.toFixed(2)),
        framesAnalyzed: extractedFrames.length,
        language: targetLanguage,
        tone: targetTone,
        segments: cleanSegments,
        rawText,
        srtContent,
      });
    } catch (err: any) {
      console.error("Analyze video script error:", err);
      const msg = err?.message || "";
      if (err?.status === 429 || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota")) {
        return res.status(429).json({
          error: "Quota Gemini temporairement atteint. Réessayez dans un instant.",
        });
      }
      if (msg.includes("API_KEY_INVALID") || msg.includes("API key not valid") || msg.includes("PERMISSION_DENIED")) {
        return res.status(401).json({
          error: "Clé API Gemini invalide ou expirée. Vérifiez vos Réglages.",
        });
      }
      return res.status(500).json({
        error: msg || "Erreur lors de l'analyse de la vidéo.",
      });
    } finally {
      try {
        if (fs.existsSync(tempDir)) {
          fs.rmSync(tempDir, { recursive: true, force: true });
        }
      } catch {
        // ignore temp cleanup errors
      }
    }
  });

  // Acoustic Voice Profile Analysis Endpoint (Audio Sample -> Voice Design Parameters)
  app.post("/api/voice-profile/analyze", upload.single("file"), async (req, res) => {
    const fs = (await import('fs')).default;
    const path = (await import('path')).default;
    const ffmpeg = await getConfiguredFfmpeg();
    const os = (await import('os')).default;

    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const tempInputPath = path.join(os.tmpdir(), `voice-in-${stamp}`);
    const tempOutputPath = path.join(os.tmpdir(), `voice-out-${stamp}.mp3`);

    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: "Aucun fichier ou enregistrement vocal fourni." });
      }

      const effectiveKey = extractEffectiveApiKey(req);
      if (!effectiveKey) {
        return res.status(401).json({ error: "Clé API Gemini requise pour analyser l'empreinte vocale. Configurez-la dans les Réglages." });
      }

      fs.writeFileSync(tempInputPath, file.buffer);

      await new Promise<void>((resolve, reject) => {
        ffmpeg(tempInputPath)
          .noVideo()
          .toFormat('mp3')
          .audioChannels(1)
          .audioBitrate('64k')
          .audioFrequency(16000)
          .on('end', () => resolve())
          .on('error', () => {
            ffmpeg(tempInputPath)
              .toFormat('mp3')
              .audioChannels(1)
              .audioBitrate('64k')
              .on('end', () => resolve())
              .on('error', reject)
              .save(tempOutputPath);
          })
          .save(tempOutputPath);
      });

      const audioBuffer = fs.readFileSync(tempOutputPath);
      const effectiveAi = getEffectiveAi(effectiveKey);

      const analysisPrompt = `Tu es un ingénieur du son et directeur artistique spécialisé dans l'analyse acoustique et le Voice Design.
Écoute attentivement cet extrait vocal et extrais son profil acoustique pour configurer une voix de synthèse expressive fidèle à son caractère :

1. recommendedBaseVoice : Choisis la voix Gemini de base la plus proche parmi EXACTEMENT ces 5 valeurs :
   - "Charon" : voix masculine grave, profonde, résonnante et posée
   - "Fenrir" : voix masculine directe, nette, structurée
   - "Puck" : voix masculine claire, dynamique et énergique
   - "Kore" : voix féminine mélodieuse, articulée et chaleureuse
   - "Zephyr" : voix féminine douce, feutrée et apaisante
2. estimatedPitchFactor : facteur de calibrage entre 0.80 et 1.20 (1.00 = neutre ; < 1.00 si la voix est plus grave que la base choisie ; > 1.00 si plus claire/aiguë).
3. detectedGenderLabel : une des 3 descriptions exactes suivantes selon le registre entendu :
   - "voix masculine grave, profonde et résonnante (homme)"
   - "voix féminine mélodieuse, claire et expressive (femme)"
   - "voix neutre, posée et feutrée"
4. detectedPace : rythme d'élocution parmi EXACTEMENT : "lent", "pose", "naturel", "dynamique", "rapide".
5. detectedTimbreTags : liste de 2 à 4 qualificatifs courts en français (ex: ["Grave & Boisé", "Chaleureux", "Posé & Serein"]).
6. voiceDesignPrompt : consigne détaillée en français (2 phrases max) décrivant le grain de voix, l'intonation, la respiration, l'accentuation et la présence microphonique à reproduire en synthèse vocale.
7. analysisSummary : court bilan en français (1 à 2 phrases) expliquant ce qui a été détecté dans l'échantillon audio.`;

      const modelsToTry = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];
      let analysisJson: any = null;
      let lastError: any = null;

      for (const m of modelsToTry) {
        try {
          const response = await effectiveAi.models.generateContent({
            model: m,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: "audio/mp3",
                    data: audioBuffer.toString("base64"),
                  },
                },
                { text: analysisPrompt },
              ],
            },
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  recommendedBaseVoice: {
                    type: Type.STRING,
                    description: "Must be one of Charon, Fenrir, Puck, Kore, Zephyr",
                  },
                  estimatedPitchFactor: {
                    type: Type.NUMBER,
                    description: "Pitch calibration factor between 0.80 and 1.20",
                  },
                  detectedGenderLabel: {
                    type: Type.STRING,
                    description: "Gender/timbre preset string",
                  },
                  detectedPace: {
                    type: Type.STRING,
                    description: "Must be one of lent, pose, naturel, dynamique, rapide",
                  },
                  detectedTimbreTags: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: "2 to 4 short French timbre adjectives",
                  },
                  voiceDesignPrompt: {
                    type: Type.STRING,
                    description: "French Voice Design style instruction",
                  },
                  analysisSummary: {
                    type: Type.STRING,
                    description: "Short French summary of acoustic analysis",
                  },
                },
                required: [
                  "recommendedBaseVoice",
                  "estimatedPitchFactor",
                  "detectedGenderLabel",
                  "detectedPace",
                  "detectedTimbreTags",
                  "voiceDesignPrompt",
                  "analysisSummary",
                ],
              },
            },
          });

          const rawText = (response.text || "").trim();
          if (rawText) {
            analysisJson = JSON.parse(rawText);
            break;
          }
        } catch (err: any) {
          lastError = err;
          console.warn(`Voice profile analysis attempt with ${m} failed:`, err?.message || err);
        }
      }

      if (!analysisJson) {
        throw lastError || new Error("Impossible d'analyser l'échantillon vocal.");
      }

      const validVoices = ["Charon", "Fenrir", "Puck", "Kore", "Zephyr"];
      const validPaces = ["lent", "pose", "naturel", "dynamique", "rapide"];
      const recommendedBaseVoice = validVoices.includes(analysisJson.recommendedBaseVoice)
        ? analysisJson.recommendedBaseVoice
        : "Charon";
      const detectedPace = validPaces.includes(analysisJson.detectedPace)
        ? analysisJson.detectedPace
        : "pose";
      const pitchNum = Number(analysisJson.estimatedPitchFactor);
      const estimatedPitchFactor = Number.isFinite(pitchNum)
        ? Math.round(Math.max(0.8, Math.min(1.2, pitchNum)) * 100) / 100
        : 1.0;

      res.json({
        recommendedBaseVoice,
        estimatedPitchFactor,
        detectedGenderLabel:
          typeof analysisJson.detectedGenderLabel === "string" && analysisJson.detectedGenderLabel.trim()
            ? analysisJson.detectedGenderLabel.trim()
            : "voix masculine grave, profonde et résonnante (homme)",
        detectedPace,
        detectedTimbreTags: Array.isArray(analysisJson.detectedTimbreTags)
          ? analysisJson.detectedTimbreTags.slice(0, 5).map(String)
          : ["Chaleureux", "Posé & Serein"],
        voiceDesignPrompt:
          typeof analysisJson.voiceDesignPrompt === "string"
            ? analysisJson.voiceDesignPrompt.trim()
            : "",
        analysisSummary:
          typeof analysisJson.analysisSummary === "string"
            ? analysisJson.analysisSummary.trim()
            : "Analyse acoustique terminée.",
      });
    } catch (err: any) {
      console.error("Voice profile analysis error:", err);
      const msg = err?.message || "";
      if (err?.status === 429 || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota")) {
        return res.status(429).json({
          error: "Quota Gemini temporairement atteint pour l'analyse vocale. Réessayez dans un instant ou sculptez votre profil manuellement ci-dessous.",
        });
      }
      if (msg.includes("API_KEY_INVALID") || msg.includes("API key not valid") || msg.includes("PERMISSION_DENIED")) {
        return res.status(401).json({
          error: "Clé API Gemini invalide ou expirée. Vérifiez votre clé dans les Réglages.",
        });
      }
      res.status(500).json({
        error: "L'analyse acoustique de l'audio a échoué. Vérifiez que votre extrait contient bien de la parole audible.",
      });
    } finally {
      if (fs.existsSync(tempInputPath)) fs.unlinkSync(tempInputPath);
      if (fs.existsSync(tempOutputPath)) fs.unlinkSync(tempOutputPath);
    }
  });

  // Mix voice and background track endpoint
  const mixUpload = multer({ storage: multer.memoryStorage() });
  app.post("/api/mix", mixUpload.fields([{ name: 'voice' }, { name: 'backing' }]), async (req, res) => {
    const fs = (await import('fs')).default;
    const path = (await import('path')).default;
    const ffmpeg = await getConfiguredFfmpeg();
    const os = (await import('os')).default;

    const files = req.files as { [fieldname: string]: Express.Multer.File[] };
    if (!files.voice || !files.backing) return res.status(400).json({ error: "Missing audio files" });

    const voicePath = path.join(os.tmpdir(), `voice-${Date.now()}.wav`);
    const backingPath = path.join(os.tmpdir(), `backing-${Date.now()}.wav`);
    const outputPath = path.join(os.tmpdir(), `mix-${Date.now()}.mp3`);

    try {
      fs.writeFileSync(voicePath, files.voice[0].buffer);
      fs.writeFileSync(backingPath, files.backing[0].buffer);

      await new Promise((resolve, reject) => {
        ffmpeg()
          .input(voicePath)
          .input(backingPath)
          .complexFilter([
            '[1:a]volume=0.5[a1]', // Backing track volume 50%
            '[0:a][a1]amix=inputs=2:duration=first'
          ])
          .toFormat('mp3')
          .on('end', resolve)
          .on('error', reject)
          .save(outputPath);
      });

      const mixBuffer = fs.readFileSync(outputPath);
      res.set('Content-Type', 'audio/mpeg');
      res.send(mixBuffer);
    } catch (err) {
      console.error("Mixing error:", err);
      res.status(500).json({ error: "Erreur lors du mixage" });
    } finally {
      if (fs.existsSync(voicePath)) fs.unlinkSync(voicePath);
      if (fs.existsSync(backingPath)) fs.unlinkSync(backingPath);
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    }
  });

  // Export edited video with voiceover, background music, and burned-in / embedded subtitles
  const videoExportUpload = multer({ 
    storage: multer.memoryStorage(), 
    limits: { fileSize: 150 * 1024 * 1024 } 
  });
  app.post("/api/export-video", videoExportUpload.fields([
    { name: 'video', maxCount: 1 }, 
    { name: 'voice', maxCount: 1 },
    { name: 'music', maxCount: 1 }
  ]), async (req, res) => {
    console.log("Export video request received");
    const fs = (await import('fs')).default;
    const path = (await import('path')).default;
    const ffmpeg = await getConfiguredFfmpeg();
    const os = (await import('os')).default;

    if (!hasFfmpegBinary()) {
      return res.status(501).json({
        error: "FFmpeg indisponible sur ce serveur.",
        code: "FFMPEG_UNAVAILABLE",
      });
    }

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    const videoFile = files?.video?.[0];
    const voiceFile = files?.voice?.[0];
    const musicFile = files?.music?.[0];

    if (!videoFile) {
      return res.status(400).json({ error: "Fichier vidéo manquant." });
    }

    const {
      srtContent = '',
      burnSubtitles = 'true',
      originalAudioVolume = '0.0', // '0.0' for replace, '0.2' for ducking background
      voiceVolume = '1.0',
      voiceDelaySeconds = '0',
      musicVolume = '0.3',
      subtitleStyle = 'yellow', // 'yellow' | 'classic' | 'afro'
      subtitlePosition = 'bottom', // 'bottom' | 'center' | 'top'
      subtitleFontSize = '18',
      subtitleBgOpacity = '80',
      subtitleBgTint = 'auto',
      subtitleOutline = 'true',
      subtitleUppercase = 'false',
    } = req.body;

    const inferExt = (f?: Express.Multer.File, fallback = '.bin') => {
      if (!f) return fallback;
      const ext = path.extname(f.originalname || '').toLowerCase();
      if (ext && ext.length <= 6) return ext;
      const mime = (f.mimetype || '').toLowerCase();
      if (mime.includes('wav')) return '.wav';
      if (mime.includes('webm')) return '.webm';
      if (mime.includes('ogg')) return '.ogg';
      if (mime.includes('mp4') || mime.includes('m4a')) return mime.startsWith('audio') ? '.m4a' : '.mp4';
      if (mime.includes('mpeg') || mime.includes('mp3')) return '.mp3';
      if (mime.includes('quicktime')) return '.mov';
      return fallback;
    };

    const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const tempVideoPath = path.join(os.tmpdir(), `in-vid-${tempId}${inferExt(videoFile, '.mp4')}`);
    const tempVoicePath = voiceFile ? path.join(os.tmpdir(), `in-voice-${tempId}${inferExt(voiceFile, '.wav')}`) : null;
    const tempMusicPath = musicFile ? path.join(os.tmpdir(), `in-music-${tempId}${inferExt(musicFile, '.wav')}`) : null;
    const tempSrtPath = path.join(os.tmpdir(), `sub-${tempId}.srt`);
    const tempOutputPath = path.join(os.tmpdir(), `out-vid-${tempId}.mp4`);

    try {
      fs.writeFileSync(tempVideoPath, videoFile.buffer);

      if (voiceFile && tempVoicePath) {
        fs.writeFileSync(tempVoicePath, voiceFile.buffer);
      }

      if (musicFile && tempMusicPath) {
        fs.writeFileSync(tempMusicPath, musicFile.buffer);
      }

      const shouldBurnSubs = burnSubtitles === 'true' && srtContent && srtContent.trim().length > 0;
      if (shouldBurnSubs) {
        const normalizedSrt = srtContent.trim().replace(/\r\n/g, '\n');
        fs.writeFileSync(tempSrtPath, normalizedSrt, 'utf8');
      }

      // Probe video streams to detect whether an original audio track exists and obtain duration
      const probeData: any = hasFfprobeBinary()
        ? await new Promise((resolve) => {
            ffmpeg.ffprobe(tempVideoPath, (err, metadata) => {
              if (err) resolve(null);
              else resolve(metadata);
            });
          })
        : null;
      const hasVideoAudioStream = Array.isArray(probeData?.streams)
        ? probeData.streams.some((s: any) => s.codec_type === 'audio')
        : false;
      const probedDuration = Number(probeData?.format?.duration);
      const videoDuration = Number.isFinite(probedDuration) && probedDuration > 0 ? probedDuration : 0;

      await new Promise<void>((resolve, reject) => {
        let command = ffmpeg().input(tempVideoPath);
        let nextInputIdx = 1;
        let voiceInputIdx: number | null = null;
        let musicInputIdx: number | null = null;

        if (tempVoicePath) {
          command = command.input(tempVoicePath);
          voiceInputIdx = nextInputIdx++;
        }
        if (tempMusicPath) {
          command = command.input(tempMusicPath).inputOptions(['-stream_loop -1']);
          musicInputIdx = nextInputIdx++;
        }

        const origVol = Math.max(0, Math.min(1, parseFloat(originalAudioVolume) || 0));
        const vVol = Math.max(0, Math.min(2, parseFloat(voiceVolume) || 1.0));
        const mVol = Math.max(0, Math.min(2, parseFloat(musicVolume) || 0.3));
        const vDelayMs = Math.round(Math.max(0, Math.min(300, parseFloat(voiceDelaySeconds) || 0)) * 1000);
        const fontSize = Math.round(Math.max(12, Math.min(34, parseFloat(subtitleFontSize) || 18)));

        const complexFilters: string[] = [];
        let videoMap = '0:v';

        // 1. Ensure even dimensions for H.264 yuv420p hardware decoders + optional burned-in subtitles
        if (shouldBurnSubs) {
          const alignment = subtitlePosition === 'top' ? 6 : subtitlePosition === 'center' ? 5 : 2;
          const marginV = subtitlePosition === 'center' ? 10 : 32;
          const parsedBgOp = Math.max(0, Math.min(100, Number(subtitleBgOpacity)));
          const bgOpacityPct = Number.isFinite(parsedBgOp) ? parsedBgOp : 80;
          const useOutline = String(subtitleOutline) !== 'false';
          const useUppercase = String(subtitleUppercase) === 'true';

          let primaryColour = '&H0000FFFF';
          let bgBgr = '000000';
          if (subtitleStyle === 'classic') {
            primaryColour = '&H00FFFFFF';
          } else if (subtitleStyle === 'afro') {
            primaryColour = '&H0033CCFF';
            bgBgr = '040F1C';
          }
          if (subtitleBgTint === 'black') bgBgr = '000000';
          else if (subtitleBgTint === 'obsidian') bgBgr = '1B1111';
          else if (subtitleBgTint === 'amber') bgBgr = '040F1C';
          else if (subtitleBgTint === 'navy') bgBgr = '1C1006';

          const assAlpha = Math.round((1 - bgOpacityPct / 100) * 255)
            .toString(16)
            .padStart(2, '0')
            .toUpperCase();
          const backColour = `&H${assAlpha}${bgBgr}`;
          const borderStyle = bgOpacityPct <= 0 ? 1 : 4;
          const outline = bgOpacityPct <= 0 ? (useOutline ? 2.5 : 0.8) : (useOutline ? 1.5 : 0);
          const shadow = useOutline ? 1.5 : 0;

          if (useUppercase) {
            try {
              const srtRaw = fs.readFileSync(tempSrtPath, 'utf8');
              const upperSrt = srtRaw
                .split('\n')
                .map((line) => (/^\d+$/.test(line.trim()) || line.includes('-->') ? line : line.toUpperCase()))
                .join('\n');
              fs.writeFileSync(tempSrtPath, upperSrt, 'utf8');
            } catch {}
          }

          const bundledFontsDir = path.join(__dirname, 'assets', 'fonts');
          const hasBundledFonts = fs.existsSync(bundledFontsDir);
          const escapedFontsDir = bundledFontsDir.replace(/\\/g, '/').replace(/:/g, '\\:');
          const forceStyle = `Fontname=DejaVu Sans,Fontsize=${fontSize},PrimaryColour=${primaryColour},BackColour=${backColour},BorderStyle=${borderStyle},Outline=${outline},Shadow=${shadow},Alignment=${alignment},MarginV=${marginV}`;
          const escapedSrtPath = tempSrtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
          const fontsOpt = hasBundledFonts ? `:fontsdir='${escapedFontsDir}'` : '';
          complexFilters.push(`[0:v]scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1,subtitles='${escapedSrtPath}'${fontsOpt}:charenc=UTF-8:force_style='${forceStyle}'[vsub]`);
          videoMap = '[vsub]';
        } else {
          complexFilters.push(`[0:v]scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1[vnorm]`);
          videoMap = '[vnorm]';
        }

        // 2. Audio mixing with flexible inputs (only reference [0:a] if video actually has audio!)
        const audioTags: string[] = [];
        if (hasVideoAudioStream && origVol > 0) {
          complexFilters.push(`[0:a]volume=${origVol}[orig_a]`);
          audioTags.push('[orig_a]');
        }
        if (voiceInputIdx !== null) {
          const voiceChain: string[] = [`volume=${vVol}`];
          if (vDelayMs > 0) {
            voiceChain.push(`adelay=${vDelayMs}:all=1`);
          }
          if (videoDuration > 0) {
            voiceChain.push(`apad=whole_dur=${videoDuration.toFixed(3)}`);
          }
          complexFilters.push(`[${voiceInputIdx}:a]${voiceChain.join(',')}[voice_a]`);
          audioTags.push('[voice_a]');
        }
        if (musicInputIdx !== null) {
          const musicChain: string[] = [`volume=${mVol}`];
          if (videoDuration > 0) {
            musicChain.push(`atrim=0:${videoDuration.toFixed(3)},asetpts=PTS-STARTPTS`);
          }
          complexFilters.push(`[${musicInputIdx}:a]${musicChain.join(',')}[music_a]`);
          audioTags.push('[music_a]');
        }

        let audioMap: string | null = null;
        if (audioTags.length === 1) {
          audioMap = audioTags[0];
        } else if (audioTags.length > 1) {
          complexFilters.push(`${audioTags.join('')}amix=inputs=${audioTags.length}:duration=longest:dropout_transition=2:normalize=0[mixed_a]`);
          audioMap = '[mixed_a]';
        } else if (hasVideoAudioStream && origVol === 0 && !voiceFile && !musicFile) {
          audioMap = null; // explicitly muted video
        } else if (hasVideoAudioStream) {
          audioMap = '0:a';
        }

        if (complexFilters.length > 0) {
          command = command.complexFilter(complexFilters);
        }

        const outOpts = [
          `-map ${videoMap}`,
          ...(audioMap ? [`-map ${audioMap}`, '-c:a aac', '-b:a 192k', '-ar 44100', '-ac 2'] : ['-an']),
          '-c:v libx264',
          '-profile:v high',
          '-level 4.1',
          '-pix_fmt yuv420p',
          '-color_primaries bt709',
          '-color_trc bt709',
          '-colorspace bt709',
          '-vsync cfr',
          '-preset faster',
          '-crf 18',
          ...(videoDuration > 0 ? [`-t ${videoDuration.toFixed(3)}`] : []),
          '-movflags +faststart',
          '-max_muxing_queue_size 1024'
        ];

        command
          .outputOptions(outOpts)
          .toFormat('mp4')
          .on('start', (cmdLine) => {
            console.log("Running ffmpeg video export:", cmdLine);
          })
          .on('end', () => resolve())
          .on('error', (err) => {
            console.error("FFmpeg video export failed:", err);
            reject(err);
          })
          .save(tempOutputPath);
      });

      const videoBuffer = fs.readFileSync(tempOutputPath);
      const safeOutName = String(req.body?.outputFilename || 'voxart-video-edited.mp4').replace(/[\\/:*?"<>|]+/g, '_');
      const dlUrl = registerPendingDownload(videoBuffer, 'video/mp4', safeOutName.endsWith('.mp4') ? safeOutName : `${safeOutName}.mp4`);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Length', String(videoBuffer.length));
      res.setHeader('X-Download-Url', dlUrl);
      res.setHeader('Access-Control-Expose-Headers', 'X-Download-Url');
      res.setHeader('Content-Disposition', `attachment; filename="${safeOutName.endsWith('.mp4') ? safeOutName : `${safeOutName}.mp4`}"`);
      res.send(videoBuffer);
    } catch (err: any) {
      console.error("Video export server error:", err);
      res.status(500).json({ error: "Échec de l'assemblage vidéo et des sous-titres: " + (err?.message || err) });
    } finally {
      if (fs.existsSync(tempVideoPath)) try { fs.unlinkSync(tempVideoPath); } catch {}
      if (tempVoicePath && fs.existsSync(tempVoicePath)) try { fs.unlinkSync(tempVoicePath); } catch {}
      if (tempMusicPath && fs.existsSync(tempMusicPath)) try { fs.unlinkSync(tempMusicPath); } catch {}
      if (fs.existsSync(tempSrtPath)) try { fs.unlinkSync(tempSrtPath); } catch {}
      if (fs.existsSync(tempOutputPath)) try { fs.unlinkSync(tempOutputPath); } catch {}
    }
  });

  // Compile Slam & Poésie video directly to universal mobile-compatible H.264/AAC MP4
  app.post("/api/compile-slam-video", videoExportUpload.fields([
    { name: 'audio', maxCount: 1 },
    { name: 'image', maxCount: 1 },
    { name: 'video', maxCount: 1 }
  ]), async (req, res) => {
    const fs = (await import('fs')).default;
    const path = (await import('path')).default;
    const ffmpeg = await getConfiguredFfmpeg();
    const os = (await import('os')).default;

    if (!hasFfmpegBinary()) {
      return res.status(501).json({
        error: "FFmpeg indisponible sur ce serveur.",
        code: "FFMPEG_UNAVAILABLE",
      });
    }

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    const audioFile = files?.audio?.[0];
    const imageFile = files?.image?.[0];
    const videoFile = files?.video?.[0];

    if (!audioFile) {
      return res.status(400).json({ error: "Fichier audio manquant pour la compilation vidéo." });
    }

    const rawW = parseInt(req.body?.width || '1080', 10) || 1080;
    const rawH = parseInt(req.body?.height || '1920', 10) || 1920;
    const width = Math.max(320, Math.min(1920, rawW % 2 === 0 ? rawW : rawW - 1));
    const height = Math.max(320, Math.min(1920, rawH % 2 === 0 ? rawH : rawH - 1));
    const fallbackDur = Math.max(2, Math.min(1800, parseFloat(req.body?.durationSec || '10') || 10));
    const subtitleStyle = String(req.body?.subtitleStyle || 'gold_slam');
    const subtitlePosition = String(req.body?.subtitlePosition || 'bottom');
    const subtitleFontPx = Math.max(22, Math.min(96, parseInt(req.body?.subtitleFontPx || '48', 10) || 48));
    const parsedSlamOp = Number(req.body?.subtitleBgOpacity ?? 80);
    const slamBgOpacityPct = Math.max(0, Math.min(100, Number.isFinite(parsedSlamOp) ? parsedSlamOp : 80));
    const slamBgTint = String(req.body?.subtitleBgTint || 'auto');
    const slamUseOutline = String(req.body?.subtitleOutline ?? 'true') !== 'false';
    const slamUseUppercase = String(req.body?.subtitleUppercase ?? 'false') === 'true';

    let segments: Array<{ start: number; end: number; text: string }> = [];
    try {
      const parsed = JSON.parse(req.body?.segmentsJson || '[]');
      if (Array.isArray(parsed)) {
        segments = parsed.filter((s) => s && typeof s.text === 'string' && s.text.trim().length > 0);
      }
    } catch {
      segments = [];
    }

    const inferAudioExt = (f: Express.Multer.File) => {
      const ext = path.extname(f.originalname || '').toLowerCase();
      if (ext && ext.length <= 6) return ext;
      const mime = (f.mimetype || '').toLowerCase();
      if (mime.includes('wav')) return '.wav';
      if (mime.includes('mp3') || mime.includes('mpeg')) return '.mp3';
      if (mime.includes('ogg')) return '.ogg';
      if (mime.includes('webm')) return '.webm';
      return '.wav';
    };

    const inferImgExt = (f: Express.Multer.File) => {
      const mime = (f.mimetype || '').toLowerCase();
      if (mime.includes('png')) return '.png';
      if (mime.includes('webp')) return '.webp';
      return '.jpg';
    };

    const inferVidExt = (f: Express.Multer.File) => {
      const mime = (f.mimetype || '').toLowerCase();
      if (mime.includes('webm')) return '.webm';
      if (mime.includes('quicktime') || mime.includes('mov')) return '.mov';
      return '.mp4';
    };

    const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const tempAudioPath = path.join(os.tmpdir(), `slam-aud-${tempId}${inferAudioExt(audioFile)}`);
    const tempImagePath = imageFile ? path.join(os.tmpdir(), `slam-img-${tempId}${inferImgExt(imageFile)}`) : null;
    const tempFallbackImgPath = !imageFile && !videoFile ? path.join(os.tmpdir(), `slam-bg-${tempId}.ppm`) : null;
    const tempVideoPath = videoFile ? path.join(os.tmpdir(), `slam-vid-${tempId}${inferVidExt(videoFile)}`) : null;
    const tempAssPath = path.join(os.tmpdir(), `slam-sub-${tempId}.ass`);
    const tempOutputPath = path.join(os.tmpdir(), `slam-out-${tempId}.mp4`);

    const toAssTime = (sec: number) => {
      const safe = Math.max(0, sec);
      const h = Math.floor(safe / 3600);
      const m = Math.floor((safe % 3600) / 60);
      const s = Math.floor(safe % 60);
      const cs = Math.min(99, Math.round((safe - Math.floor(safe)) * 100));
      const pad2 = (n: number) => String(n).padStart(2, '0');
      return `${h}:${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
    };

    try {
      fs.writeFileSync(tempAudioPath, audioFile.buffer);
      if (imageFile && tempImagePath) {
        fs.writeFileSync(tempImagePath, imageFile.buffer);
      }
      if (videoFile && tempVideoPath) {
        fs.writeFileSync(tempVideoPath, videoFile.buffer);
      }
      if (tempFallbackImgPath) {
        const header = Buffer.from('P6\n16 16\n255\n', 'ascii');
        const pixels = Buffer.alloc(16 * 16 * 3);
        for (let i = 0; i < pixels.length; i += 3) {
          pixels[i] = 0x18;
          pixels[i + 1] = 0x18;
          pixels[i + 2] = 0x25;
        }
        fs.writeFileSync(tempFallbackImgPath, Buffer.concat([header, pixels]));
      }

      const probedAudio: any = hasFfprobeBinary()
        ? await new Promise((resolve) => {
            ffmpeg.ffprobe(tempAudioPath, (err, meta) => resolve(err ? null : meta));
          })
        : null;
      const probedDur = Number(probedAudio?.format?.duration);
      const totalDur = Number.isFinite(probedDur) && probedDur > 0.5 ? probedDur : fallbackDur;

      // Build styled ASS subtitle script at exact video resolution
      const isGold = subtitleStyle === 'gold_slam';
      const isCyan = subtitleStyle === 'neon_cyan';
      const primaryColour = isGold ? '&H008AE6FD' : isCyan ? '&H00FEF2E0' : '&H00FFFFFF';
      let slamBgBgr = isGold ? '040C14' : isCyan ? '1C1006' : '000000';
      if (slamBgTint === 'black') slamBgBgr = '000000';
      else if (slamBgTint === 'obsidian') slamBgBgr = '1B1111';
      else if (slamBgTint === 'amber') slamBgBgr = '040F1C';
      else if (slamBgTint === 'navy') slamBgBgr = '1C1006';

      const slamAssAlpha = Math.round((1 - slamBgOpacityPct / 100) * 255)
        .toString(16)
        .padStart(2, '0')
        .toUpperCase();
      const boxColour = `&H${slamAssAlpha}${slamBgBgr}`;
      const slamBorderStyle = slamBgOpacityPct <= 0 ? 1 : 3;
      const slamOutlineColour = slamBgOpacityPct <= 0 ? '&H00000000' : boxColour;
      const slamOutlineWidth = slamBgOpacityPct <= 0 ? (slamUseOutline ? 3 : 0.8) : 14;
      const slamShadowWidth = slamUseOutline ? 2 : 0;

      const alignment = subtitlePosition === 'top' ? 8 : subtitlePosition === 'center' ? 5 : 2;
      const isVertical = height > width;
      const marginV =
        subtitlePosition === 'center'
          ? 12
          : subtitlePosition === 'top'
          ? Math.round(height * (isVertical ? 0.16 : 0.14))
          : Math.round(height * (isVertical ? 0.18 : 0.16));

      const assLines: string[] = [
        '[Script Info]',
        'ScriptType: v4.00+',
        `PlayResX: ${width}`,
        `PlayResY: ${height}`,
        'WrapStyle: 2',
        'ScaledBorderAndShadow: yes',
        '',
        '[V4+ Styles]',
        'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
        `Style: SlamSub,DejaVu Sans,${subtitleFontPx},${primaryColour},&H000000FF,${slamOutlineColour},${boxColour},-1,0,0,0,100,100,0,0,${slamBorderStyle},${slamOutlineWidth},${slamShadowWidth},${alignment},40,40,${marginV},1`,
        '',
        '[Events]',
        'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
      ];

      let dialogueCount = 0;
      segments.forEach((seg, idx) => {
        const sStart = Math.max(0, Math.min(totalDur - 0.1, Number(seg.start) || 0));
        const nextSeg = segments[idx + 1];
        const rawEnd = Number(seg.end) || sStart + 2;
        const sEnd = Math.max(sStart + 0.15, Math.min(totalDur, nextSeg ? Math.min(rawEnd, nextSeg.start) : Math.max(rawEnd, totalDur)));
        const rawBody = String(seg.text || '')
          .replace(/\r\n/g, '\n')
          .replace(/\{/g, '(')
          .replace(/\}/g, ')')
          .trim();
        const casedBody = slamUseUppercase ? rawBody.toUpperCase() : rawBody;
        const cleanBody = casedBody
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .join('\\N');
        if (cleanBody) {
          assLines.push(`Dialogue: 0,${toAssTime(sStart)},${toAssTime(sEnd)},SlamSub,,0,0,0,,{\\fad(90,60)}${cleanBody}`);
          dialogueCount++;
        }
      });

      const hasSubtitles = dialogueCount > 0;
      if (hasSubtitles) {
        fs.writeFileSync(tempAssPath, assLines.join('\n'), 'utf8');
      }

      const runSlamFfmpeg = (useSubtitles: boolean) =>
        new Promise<void>((resolve, reject) => {
          let settled = false;
          let cmd = ffmpeg();
          if (tempVideoPath) {
            cmd = cmd.input(tempVideoPath).inputOptions(['-stream_loop -1']);
          } else if (tempImagePath) {
            cmd = cmd.input(tempImagePath).inputOptions(['-loop 1', '-framerate 30']);
          } else if (tempFallbackImgPath) {
            cmd = cmd.input(tempFallbackImgPath).inputOptions(['-loop 1', '-framerate 30']);
          }
          cmd = cmd.input(tempAudioPath);

          const escapedAss = tempAssPath.replace(/\\/g, '/').replace(/:/g, '\\:');
          const bundledFontsDir = path.join(__dirname, 'assets', 'fonts');
          const hasBundledFonts = fs.existsSync(bundledFontsDir);
          const escapedFontsDir = bundledFontsDir.replace(/\\/g, '/').replace(/:/g, '\\:');
          const assFilter = hasBundledFonts
            ? `ass='${escapedAss}':fontsdir='${escapedFontsDir}'`
            : `ass='${escapedAss}'`;
          const vfChain = [
            `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos`,
            `crop=${width}:${height}`,
            'setsar=1',
            ...(useSubtitles ? [assFilter] : []),
          ].join(',');

          const outOpts = [
            '-map [vout]',
            '-map 1:a',
            '-c:v libx264',
            '-profile:v high',
            '-level 4.1',
            '-pix_fmt yuv420p',
            '-color_primaries bt709',
            '-color_trc bt709',
            '-colorspace bt709',
            '-r 30',
            '-g 60',
            '-vsync cfr',
            '-preset faster',
            ...(tempVideoPath ? [] : ['-tune stillimage']),
            '-crf 18',
            '-c:a aac',
            '-b:a 192k',
            '-ar 44100',
            '-ac 2',
            `-t ${totalDur.toFixed(3)}`,
            '-movflags +faststart',
            '-max_muxing_queue_size 1024',
          ];

          const watchdog = setTimeout(() => {
            if (settled) return;
            settled = true;
            try {
              (cmd as any)?.kill?.('SIGKILL');
            } catch {}
            reject(new Error('Délai FFmpeg dépassé lors de la compilation vidéo.'));
          }, 55_000);

          cmd
            .complexFilter([`[0:v]${vfChain}[vout]`])
            .outputOptions(outOpts)
            .toFormat('mp4')
            .on('end', () => {
              if (settled) return;
              settled = true;
              clearTimeout(watchdog);
              resolve();
            })
            .on('error', (err) => {
              if (settled) return;
              settled = true;
              clearTimeout(watchdog);
              console.error('Slam FFmpeg compile failed:', err);
              reject(err);
            })
            .save(tempOutputPath);
        });

      try {
        await runSlamFfmpeg(hasSubtitles);
      } catch (subErr: any) {
        const msg = String(subErr?.message || '');
        if (hasSubtitles && /ass|libass|font|filter/i.test(msg)) {
          console.warn('Slam ASS subtitle filter failed, retrying video without burned ASS filter:', msg);
          await runSlamFfmpeg(false);
        } else {
          throw subErr;
        }
      }

      const mp4Buffer = fs.readFileSync(tempOutputPath);
      const safeOutName = String(req.body?.outputFilename || 'voxart-slam-video.mp4').replace(/[\\/:*?"<>|]+/g, '_');
      const finalOutName = safeOutName.endsWith('.mp4') ? safeOutName : `${safeOutName}.mp4`;
      const dlUrl = registerPendingDownload(mp4Buffer, 'video/mp4', finalOutName);
      if (String(req.body?.responseMode || '').toLowerCase() === 'json') {
        return res.json({
          url: dlUrl,
          filename: finalOutName,
          sizeBytes: mp4Buffer.length,
        });
      }
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Length', String(mp4Buffer.length));
      res.setHeader('X-Download-Url', dlUrl);
      res.setHeader('Access-Control-Expose-Headers', 'X-Download-Url');
      res.setHeader('Content-Disposition', `attachment; filename="${finalOutName}"`);
      res.send(mp4Buffer);
    } catch (err: any) {
      console.error('Slam video compile error:', err);
      res.status(500).json({ error: "Erreur lors de la compilation MP4 : " + (err?.message || err) });
    } finally {
      if (fs.existsSync(tempAudioPath)) try { fs.unlinkSync(tempAudioPath); } catch {}
      if (tempImagePath && fs.existsSync(tempImagePath)) try { fs.unlinkSync(tempImagePath); } catch {}
      if (tempFallbackImgPath && fs.existsSync(tempFallbackImgPath)) try { fs.unlinkSync(tempFallbackImgPath); } catch {}
      if (tempVideoPath && fs.existsSync(tempVideoPath)) try { fs.unlinkSync(tempVideoPath); } catch {}
      if (fs.existsSync(tempAssPath)) try { fs.unlinkSync(tempAssPath); } catch {}
      if (fs.existsSync(tempOutputPath)) try { fs.unlinkSync(tempOutputPath); } catch {}
    }
  });

  // Expiring HTTP download relay so Android / mobile iframes save exact .wav/.mp3/.mp4/.srt/.zip filenames instead of <uuid>.bin
  const pendingDownloads = new Map<string, { buffer: Buffer; mime: string; filename: string; expiresAt: number }>();
  const DOWNLOAD_TTL_MS = 30 * 60_000;

  function prunePendingDownloads() {
    const now = Date.now();
    for (const [k, v] of pendingDownloads.entries()) {
      if (v.expiresAt <= now) pendingDownloads.delete(k);
    }
    let totalBytes = 0;
    for (const v of pendingDownloads.values()) totalBytes += v.buffer.length;
    if (totalBytes > 250 * 1024 * 1024) {
      for (const k of pendingDownloads.keys()) {
        const removed = pendingDownloads.get(k);
        pendingDownloads.delete(k);
        if (removed) totalBytes -= removed.buffer.length;
        if (totalBytes <= 180 * 1024 * 1024) break;
      }
    }
  }

  function sanitizeDownloadFilenameForAndroid(rawFilename: string): string {
    const raw = (rawFilename || 'VoxArt_Export.mp3').trim();
    const lastDot = raw.lastIndexOf('.');
    const hasExt = lastDot > 0 && lastDot < raw.length - 1;
    const rawBase = hasExt ? raw.slice(0, lastDot) : raw;
    const rawExt = hasExt ? raw.slice(lastDot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
    const asciiBase = rawBase
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80) || 'VoxArt_Export';
    const safeExt = rawExt && rawExt !== 'bin' ? rawExt : 'mp3';
    return `${asciiBase}.${safeExt}`;
  }

  function cleanBinaryMimeForAndroid(mime: string, filename: string): string {
    const lower = filename.toLowerCase();
    if (lower.endsWith('.mp3')) return 'audio/mpeg';
    if (lower.endsWith('.m4a')) return 'audio/mp4';
    if (lower.endsWith('.wav')) return 'audio/wav';
    if (lower.endsWith('.ogg')) return 'audio/ogg';
    if (lower.endsWith('.mp4')) return 'video/mp4';
    if (lower.endsWith('.webm')) return 'video/webm';
    if (lower.endsWith('.zip')) return 'application/zip';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.srt') || lower.endsWith('.vtt') || lower.endsWith('.txt')) return 'text/plain';
    if (lower.endsWith('.json')) return 'application/json';
    return (mime || 'application/octet-stream').split(';')[0].trim() || 'application/octet-stream';
  }

  function registerPendingDownload(buffer: Buffer, mime: string, rawFilename: string): string {
    prunePendingDownloads();
    const cleanedName = sanitizeDownloadFilenameForAndroid(rawFilename);
    const cleanMime = cleanBinaryMimeForAndroid(mime, cleanedName);
    const dlId = `dl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    pendingDownloads.set(dlId, {
      buffer,
      mime: cleanMime,
      filename: cleanedName,
      expiresAt: Date.now() + DOWNLOAD_TTL_MS,
    });
    return `/api/download/${dlId}/${encodeURIComponent(cleanedName)}`;
  }

  function buildServerFfmpegMetadataPairs(reqBody: any, fallbackFilename: string): Array<[string, string]> {
    let parsed: any = {};
    try {
      if (typeof reqBody?.metadata === 'string' && reqBody.metadata.trim()) {
        parsed = JSON.parse(reqBody.metadata);
      }
    } catch {
      parsed = {};
    }
    const cleanBase = String(fallbackFilename || 'VoxArt_Audio')
      .replace(/\.(wav|mp3|ogg|webm|m4a|aac|bin)$/i, '')
      .replace(/[_]+/g, ' ')
      .trim() || 'VoxArt Audio';
    const sanitizeMeta = (val: unknown, fallback: string) =>
      String(val || fallback).replace(/[\r\n]+/g, ' ').trim() || fallback;

    const includeRichDetails =
      typeof parsed.includeRichDetails === 'boolean'
        ? parsed.includeRichDetails
        : parsed.includeAuthorDetails !== false;
    const title = sanitizeMeta(parsed.title, cleanBase);
    const artist = sanitizeMeta(
      parsed.artist,
      includeRichDetails ? 'RidiaLArt · RidiaLArt-Vision' : 'VoxArt Studio'
    );
    const album = sanitizeMeta(parsed.album, 'VoxArt Studio');
    const artworkCategory = sanitizeMeta(parsed.artworkCategory || parsed.genre, 'Voix Off & Studio');
    const genre = artworkCategory;
    const rawDate = sanitizeMeta(parsed.creationDate, '');
    const year = /^\d{4}-\d{2}-\d{2}/.test(rawDate)
      ? rawDate.slice(0, 4)
      : sanitizeMeta(parsed.year, String(new Date().getFullYear()));
    const creationDate = /^\d{4}-\d{2}-\d{2}/.test(rawDate)
      ? rawDate.slice(0, 10)
      : year;
    const authorBio = sanitizeMeta(parsed.authorBio, '');
    const baseComment = sanitizeMeta(parsed.comment, '#VoxArt');
    const commentAlreadyRich = baseComment.includes("Catégorie de l'œuvre :") || baseComment.includes('Biographie :');
    const comment =
      includeRichDetails && !commentAlreadyRich && (authorBio || artworkCategory || creationDate)
        ? [
            `Catégorie : ${artworkCategory}`,
            `Création : ${creationDate}`,
            authorBio ? `Biographie : ${authorBio}` : '',
            baseComment,
          ]
            .filter(Boolean)
            .join(' | ')
        : baseComment;

    const pairs: Array<[string, string]> = [
      ['-metadata', `title=${title}`],
      ['-metadata', `artist=${artist}`],
      ['-metadata', `album=${album}`],
      ['-metadata', `genre=${genre}`],
      ['-metadata', `grouping=${artworkCategory}`],
      ['-metadata', `comment=${comment}`],
      ['-metadata', `date=${creationDate}`],
    ];

    if (includeRichDetails) {
      pairs.push(['-metadata', `album_artist=${sanitizeMeta(parsed.albumArtist, 'RidiaLArt-Vision')}`]);
      pairs.push(['-metadata', `composer=${sanitizeMeta(parsed.lyricist, 'Mamadou Baytir Ndiaye (RidiaLArt)')}`]);
    }

    return pairs;
  }

  app.post("/api/convert-mp3", videoExportUpload.single('file'), async (req, res) => {
    const fs = (await import('fs')).default;
    const path = (await import('path')).default;
    const ffmpeg = await getConfiguredFfmpeg();
    const os = (await import('os')).default;

    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      return res.status(400).json({ error: "Fichier audio manquant pour la conversion MP3." });
    }

    const tid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const ext = path.extname(file.originalname || '').toLowerCase() || '.wav';
    const inPath = path.join(os.tmpdir(), `mp3-in-${tid}${ext}`);
    const outPath = path.join(os.tmpdir(), `mp3-out-${tid}.mp3`);
    const rawName = String(req.body?.filename || 'VoxArt_Audio.mp3').replace(/[\\/:*?"<>|\r\n]+/g, '_');
    const metaPairs = buildServerFfmpegMetadataPairs(req.body, rawName);

    try {
      fs.writeFileSync(inPath, file.buffer);
      await new Promise<void>((resolve, reject) => {
        let cmd = ffmpeg(inPath)
          .noVideo()
          .audioCodec('libmp3lame')
          .audioBitrate('192k')
          .audioFrequency(44100)
          .audioChannels(2)
          .outputOptions(['-id3v2_version', '3', '-write_id3v1', '1']);
        for (const [k, v] of metaPairs) {
          cmd = cmd.outputOptions(k, v);
        }
        cmd
          .toFormat('mp3')
          .on('end', () => resolve())
          .on('error', (err) => reject(err))
          .save(outPath);
      });
      const mp3Buffer = fs.readFileSync(outPath);
      const finalName = rawName.toLowerCase().endsWith('.mp3') ? rawName : `${rawName}.mp3`;
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(mp3Buffer.length));
      res.setHeader('Content-Disposition', `attachment; filename="${finalName}"`);
      return res.send(mp3Buffer);
    } catch (err: any) {
      console.error('MP3 conversion error:', err);
      return res.status(500).json({ error: err?.message || "Erreur lors de la conversion MP3." });
    } finally {
      if (fs.existsSync(inPath)) try { fs.unlinkSync(inPath); } catch {}
      if (fs.existsSync(outPath)) try { fs.unlinkSync(outPath); } catch {}
    }
  });

  app.post("/api/convert-m4a", videoExportUpload.single('file'), async (req, res) => {
    const fs = (await import('fs')).default;
    const path = (await import('path')).default;
    const ffmpeg = await getConfiguredFfmpeg();
    const os = (await import('os')).default;

    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      return res.status(400).json({ error: "Fichier audio manquant pour la conversion M4A." });
    }

    const mimeLower = String(file.mimetype || '').toLowerCase();
    let ext = path.extname(file.originalname || '').toLowerCase();
    if (!ext || ext === '.bin') {
      if (mimeLower.includes('webm')) ext = '.webm';
      else if (mimeLower.includes('ogg')) ext = '.ogg';
      else if (mimeLower.includes('mpeg') || mimeLower.includes('mp3')) ext = '.mp3';
      else if (mimeLower.includes('mp4') || mimeLower.includes('m4a') || mimeLower.includes('aac')) ext = '.m4a';
      else ext = '.wav';
    }

    const tid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const inPath = path.join(os.tmpdir(), `m4a-in-${tid}${ext}`);
    const outPath = path.join(os.tmpdir(), `m4a-out-${tid}.m4a`);
    const rawName = String(req.body?.filename || 'VoxArt_Audio.m4a').replace(/[\\/:*?"<>|\r\n]+/g, '_');
    const metaPairs = buildServerFfmpegMetadataPairs(req.body, rawName);

    try {
      fs.writeFileSync(inPath, file.buffer);
      await new Promise<void>((resolve, reject) => {
        let cmd = ffmpeg(inPath)
          .noVideo()
          .audioCodec('aac')
          .outputOptions([
            '-profile:a aac_low',
            '-b:a 192k',
            '-ar 44100',
            '-ac 2',
            '-movflags +faststart',
          ]);
        for (const [k, v] of metaPairs) {
          cmd = cmd.outputOptions(k, v);
        }
        cmd
          .toFormat('ipod')
          .on('end', () => resolve())
          .on('error', (err) => reject(err))
          .save(outPath);
      });
      const m4aBuffer = fs.readFileSync(outPath);
      const baseWithoutExt = rawName.replace(/\.(wav|mp3|ogg|webm|m4a|aac|bin)$/i, '');
      const finalName = `${baseWithoutExt || 'VoxArt_Audio'}.m4a`;
      res.setHeader('Content-Type', 'audio/mp4');
      res.setHeader('Content-Length', String(m4aBuffer.length));
      res.setHeader('Content-Disposition', `attachment; filename="${finalName}"`);
      return res.send(m4aBuffer);
    } catch (err: any) {
      console.error('M4A conversion error:', err);
      return res.status(500).json({ error: err?.message || "Erreur lors de la conversion M4A (AAC)." });
    } finally {
      if (fs.existsSync(inPath)) try { fs.unlinkSync(inPath); } catch {}
      if (fs.existsSync(outPath)) try { fs.unlinkSync(outPath); } catch {}
    }
  });

  app.post("/api/adapt-audio-duration", videoExportUpload.single('file'), async (req, res) => {
    const fs = (await import('fs')).default;
    const path = (await import('path')).default;
    const ffmpeg = await getConfiguredFfmpeg();
    const os = (await import('os')).default;

    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      return res.status(400).json({ error: "Fichier audio manquant pour l'adaptation de durée." });
    }

    const targetDurationSec = Math.max(1.5, Math.min(3600, parseFloat(String(req.body?.targetDurationSec || '0')) || 0));
    if (!targetDurationSec || targetDurationSec < 1.5) {
      return res.status(400).json({ error: "Durée cible invalide." });
    }

    const fallbackSourceDur = parseFloat(String(req.body?.sourceDurationSec || '0')) || 0;
    const mimeLower = String(file.mimetype || '').toLowerCase();
    let ext = path.extname(file.originalname || '').toLowerCase();
    if (!ext || ext === '.bin') {
      if (mimeLower.includes('webm')) ext = '.webm';
      else if (mimeLower.includes('ogg')) ext = '.ogg';
      else if (mimeLower.includes('mpeg') || mimeLower.includes('mp3')) ext = '.mp3';
      else if (mimeLower.includes('mp4') || mimeLower.includes('m4a') || mimeLower.includes('aac')) ext = '.m4a';
      else ext = '.wav';
    }

    const tid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const inPath = path.join(os.tmpdir(), `adapt-in-${tid}${ext}`);
    const outPath = path.join(os.tmpdir(), `adapt-out-${tid}.wav`);

    try {
      fs.writeFileSync(inPath, file.buffer);

      const probed: any = await new Promise((resolve) => {
        ffmpeg.ffprobe(inPath, (err, meta) => resolve(err ? null : meta));
      });
      const probedDur = Number(probed?.format?.duration);
      const sourceDur = Number.isFinite(probedDur) && probedDur > 0.2 ? probedDur : fallbackSourceDur;
      if (!sourceDur || sourceDur <= 0.2) {
        return res.status(400).json({ error: "Impossible de mesurer la durée de la voix off." });
      }

      const rawTempo = sourceDur / targetDurationSec;
      const MIN_TEMPO = 0.55;
      const MAX_TEMPO = 1.85;
      const clamped = rawTempo < MIN_TEMPO || rawTempo > MAX_TEMPO;
      const appliedTempo = Math.max(MIN_TEMPO, Math.min(MAX_TEMPO, rawTempo));
      const appliedDuration = sourceDur / appliedTempo;

      // Chain FFmpeg atempo stages cleanly (each stage strictly within [0.5, 2.0])
      const atempoStages: string[] = [];
      let rem = appliedTempo;
      while (rem > 2.0) {
        atempoStages.push('atempo=2.0');
        rem /= 2.0;
      }
      while (rem < 0.5) {
        atempoStages.push('atempo=0.5');
        rem /= 0.5;
      }
      atempoStages.push(`atempo=${rem.toFixed(6)}`);

      await new Promise<void>((resolve, reject) => {
        ffmpeg(inPath)
          .noVideo()
          .audioFilters(atempoStages.join(','))
          .audioFrequency(44100)
          .audioChannels(2)
          .audioCodec('pcm_s16le')
          .toFormat('wav')
          .on('end', () => resolve())
          .on('error', (err) => reject(err))
          .save(outPath);
      });

      const outProbed: any = await new Promise((resolve) => {
        ffmpeg.ffprobe(outPath, (err, meta) => resolve(err ? null : meta));
      });
      const finalDur = Number(outProbed?.format?.duration);
      const reportedDur = Number.isFinite(finalDur) && finalDur > 0.2 ? finalDur : appliedDuration;

      const outBuffer = fs.readFileSync(outPath);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(outBuffer.length));
      res.setHeader('X-Applied-Duration', reportedDur.toFixed(3));
      res.setHeader('X-Applied-Tempo', appliedTempo.toFixed(4));
      res.setHeader('X-Clamped', clamped ? 'true' : 'false');
      res.setHeader('Access-Control-Expose-Headers', 'X-Applied-Duration, X-Applied-Tempo, X-Clamped');
      return res.send(outBuffer);
    } catch (err: any) {
      console.error('Audio duration adaptation error:', err);
      return res.status(500).json({ error: err?.message || "Erreur lors de l'adaptation de la durée audio." });
    } finally {
      if (fs.existsSync(inPath)) try { fs.unlinkSync(inPath); } catch {}
      if (fs.existsSync(outPath)) try { fs.unlinkSync(outPath); } catch {}
    }
  });

  app.post("/api/prepare-download", videoExportUpload.single('file'), async (req, res) => {
    try {
      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        return res.status(400).json({ error: "Fichier manquant pour le téléchargement." });
      }
      const rawFilename = String(req.body?.filename || file.originalname || 'VoxArt_File.wav');
      let outBuffer = file.buffer;
      let outMime = String(req.body?.mimeType || file.mimetype || '').trim();
      const wantsM4a = req.body?.convertToM4a === 'true' || rawFilename.toLowerCase().endsWith('.m4a');
      const wantsMp3 = !wantsM4a && (req.body?.convertToMp3 === 'true' || rawFilename.toLowerCase().endsWith('.mp3'));

      const hasRiff =
        outBuffer.length >= 12 &&
        outBuffer[0] === 0x52 &&
        outBuffer[1] === 0x49 &&
        outBuffer[2] === 0x46 &&
        outBuffer[3] === 0x46;

      if (wantsM4a && hasRiff) {
        const fs = (await import('fs')).default;
        const path = (await import('path')).default;
        const ffmpeg = await getConfiguredFfmpeg();
        const os = (await import('os')).default;
        const tid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const inPath = path.join(os.tmpdir(), `dl-in-${tid}.wav`);
        const outPath = path.join(os.tmpdir(), `dl-out-${tid}.m4a`);
        try {
          fs.writeFileSync(inPath, outBuffer);
          await new Promise<void>((resolve, reject) => {
            ffmpeg(inPath)
              .noVideo()
              .audioCodec('aac')
              .outputOptions(['-profile:a aac_low', '-b:a 192k', '-ar 44100', '-ac 2', '-movflags +faststart'])
              .toFormat('ipod')
              .on('end', () => resolve())
              .on('error', (err) => reject(err))
              .save(outPath);
          });
          outBuffer = fs.readFileSync(outPath);
          outMime = 'audio/mp4';
        } finally {
          if (fs.existsSync(inPath)) try { fs.unlinkSync(inPath); } catch {}
          if (fs.existsSync(outPath)) try { fs.unlinkSync(outPath); } catch {}
        }
      } else if (wantsMp3 && hasRiff) {
        const fs = (await import('fs')).default;
        const path = (await import('path')).default;
        const ffmpeg = await getConfiguredFfmpeg();
        const os = (await import('os')).default;
        const tid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const inPath = path.join(os.tmpdir(), `dl-in-${tid}.wav`);
        const outPath = path.join(os.tmpdir(), `dl-out-${tid}.mp3`);
        try {
          fs.writeFileSync(inPath, outBuffer);
          await new Promise<void>((resolve, reject) => {
            ffmpeg(inPath)
              .audioCodec('libmp3lame')
              .audioBitrate('192k')
              .audioFrequency(44100)
              .audioChannels(2)
              .toFormat('mp3')
              .on('end', () => resolve())
              .on('error', (err) => reject(err))
              .save(outPath);
          });
          outBuffer = fs.readFileSync(outPath);
          outMime = 'audio/mpeg';
        } finally {
          if (fs.existsSync(inPath)) try { fs.unlinkSync(inPath); } catch {}
          if (fs.existsSync(outPath)) try { fs.unlinkSync(outPath); } catch {}
        }
      } else if (!outMime || outMime === 'application/octet-stream') {
        const lower = rawFilename.toLowerCase();
        if (lower.endsWith('.wav')) outMime = 'audio/wav';
        else if (lower.endsWith('.m4a')) outMime = 'audio/mp4';
        else if (lower.endsWith('.mp3')) outMime = 'audio/mpeg';
        else if (lower.endsWith('.mp4')) outMime = 'video/mp4';
        else if (lower.endsWith('.srt')) outMime = 'application/x-subrip; charset=utf-8';
        else if (lower.endsWith('.vtt')) outMime = 'text/vtt; charset=utf-8';
        else if (lower.endsWith('.txt')) outMime = 'text/plain; charset=utf-8';
        else if (lower.endsWith('.zip')) outMime = 'application/zip';
        else if (lower.endsWith('.json')) outMime = 'application/json; charset=utf-8';
        else if (lower.endsWith('.png')) outMime = 'image/png';
        else outMime = 'application/octet-stream';
      }

      const url = registerPendingDownload(outBuffer, outMime, rawFilename);
      return res.json({ url, filename: rawFilename });
    } catch (err: any) {
      console.error('Prepare download error:', err);
      return res.status(500).json({ error: err?.message || "Erreur lors de la préparation du téléchargement." });
    }
  });

  app.all(["/api/download/:id/:filename", "/api/download/:id"], (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(405).send("Method Not Allowed");
    }
    prunePendingDownloads();
    const entry = pendingDownloads.get(req.params.id);
    if (!entry) {
      return res.status(404).send("Lien de téléchargement expiré. Veuillez relancer l'export.");
    }
    const total = entry.buffer.length;
    const expectedExt = path.extname(entry.filename) || '';
    const requestedParam =
      typeof req.params.filename === 'string' && req.params.filename.trim()
        ? req.params.filename.trim()
        : entry.filename;
    let effectiveName = requestedParam.replace(/[\\/:*?"<>|]+/g, '_').trim() || entry.filename;
    if (expectedExt && !effectiveName.toLowerCase().endsWith(expectedExt.toLowerCase())) {
      effectiveName = `${effectiveName.replace(/\.+$/, '')}${expectedExt}`;
    }
    const asciiSafe = effectiveName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
    res.setHeader('Content-Type', entry.mime);
    res.setHeader('Accept-Ranges', 'bytes');
    // Strictly AOSP URLUtil-compatible single filename directive (trailing filename* breaks Android DownloadManager)
    res.setHeader('Content-Disposition', `attachment; filename="${asciiSafe}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', String(total));
      return res.status(200).end();
    }

    const range = req.headers.range;
    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;
        if (start >= 0 && start <= end && start < total) {
          const chunk = entry.buffer.subarray(start, end + 1);
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(chunk.length));
          return res.send(chunk);
        }
      }
    }

    res.setHeader('Content-Length', String(total));
    return res.send(entry.buffer);
  });

  // Fallback handler for Web Share Target POST /share-target when Service Worker is not yet controlling
  app.post("/share-target", upload.array("media", 5), (req, res) => {
    try {
      const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
      const payload = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        receivedAt: Date.now(),
        title: typeof req.body?.title === "string" ? req.body.title.trim() : "",
        text: typeof req.body?.text === "string" ? req.body.text.trim() : "",
        url: typeof req.body?.url === "string" ? req.body.url.trim() : "",
        filesBase64: files
          .filter((f) => f && f.buffer && f.buffer.length > 0 && f.buffer.length <= 20 * 1024 * 1024)
          .map((f) => ({
            name: f.originalname || `fichier_${Date.now()}`,
            type: f.mimetype || "application/octet-stream",
            size: f.size,
            base64: f.buffer.toString("base64"),
          })),
      };
      const safeJson = JSON.stringify(payload).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>Ouverture dans VoxArt...</title></head>
<body style="background:#181825;color:#cdd6f4;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;">
<script>
(function(){
  var data = ${safeJson};
  function b64ToBuf(b64){
    var bin = atob(b64);
    var arr = new Uint8Array(bin.length);
    for(var i=0;i<bin.length;i++){ arr[i] = bin.charCodeAt(i); }
    return arr.buffer;
  }
  var req = indexedDB.open('voxart-share-db', 1);
  req.onupgradeneeded = function(e){
    var db = e.target.result;
    if(!db.objectStoreNames.contains('incoming_shares')){
      db.createObjectStore('incoming_shares', { keyPath: 'id' });
    }
  };
  req.onsuccess = function(){
    try {
      var db = req.result;
      var files = (data.filesBase64 || []).map(function(f){
        return { name: f.name, type: f.type, size: f.size, lastModified: Date.now(), buffer: b64ToBuf(f.base64) };
      });
      var tx = db.transaction('incoming_shares', 'readwrite');
      tx.objectStore('incoming_shares').put({
        id: data.id,
        receivedAt: data.receivedAt,
        title: data.title,
        text: data.text,
        url: data.url,
        files: files
      });
      tx.oncomplete = function(){ window.location.replace('/?shared=1'); };
      tx.onerror = function(){ window.location.replace('/?shared=1'); };
    } catch (err) {
      window.location.replace('/?shared=1');
    }
  };
  req.onerror = function(){ window.location.replace('/?shared=1'); };
})();
</script>
<p>Transfert vers VoxArt Studio...</p>
</body></html>`);
    } catch {
      res.redirect(303, "/?shared=1&shareError=1");
    }
  });

  // Explicit PWA endpoints to ensure exact MIME types and instant installability
  app.get("/manifest.json", (_req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.resolve(__dirname, "public/manifest.json"));
  });

  app.get("/manifest.webmanifest", (_req, res) => {
    res.setHeader("Content-Type", "application/manifest+json");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.resolve(__dirname, "public/manifest.webmanifest"));
  });

  app.get("/sw.js", (_req, res) => {
    res.setHeader("Content-Type", "application/javascript");
    res.setHeader("Service-Worker-Allowed", "/");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.resolve(__dirname, "public/sw.js"));
  });

  // Guarantee /api/* routes always return JSON on 404 or server/Multer errors (never Vite HTML fallback)
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Endpoint API introuvable." });
  });

  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    const status =
      typeof err?.status === "number"
        ? err.status
        : typeof err?.statusCode === "number"
          ? err.statusCode
          : err?.code === "LIMIT_FILE_SIZE"
            ? 413
            : 500;
    const message =
      err?.code === "LIMIT_FILE_SIZE"
        ? "Fichier trop volumineux pour le serveur."
        : err?.message || "Erreur interne du serveur.";
    if (req.path.startsWith("/api") || req.headers.accept?.includes("application/json")) {
      return res.status(status).json({ error: message });
    }
    return next(err);
  });

  const fs = (await import("fs")).default;
  const distDir = path.join(__dirname, "dist");
  const distIndex = path.join(distDir, "index.html");
  const isProd = process.env.NODE_ENV === "production";

  if (isProd && fs.existsSync(distIndex)) {
    const zlib = (await import("zlib")).default;
    const gzipCache = new Map<string, { data: Buffer; mtimeMs: number; contentType: string; immutable: boolean }>();
    const COMPRESSIBLE_EXT: Record<string, string> = {
      ".js": "application/javascript; charset=UTF-8",
      ".mjs": "application/javascript; charset=UTF-8",
      ".css": "text/css; charset=UTF-8",
      ".html": "text/html; charset=UTF-8",
      ".svg": "image/svg+xml",
      ".json": "application/json; charset=UTF-8",
      ".webmanifest": "application/manifest+json; charset=UTF-8",
    };
    const HASHED_ASSET_RE = /^\/assets\/.+-[A-Za-z0-9_-]{6,}\.(js|mjs|css)$/;

    app.use((req, res, next) => {
      if (
        (req.method !== "GET" && req.method !== "HEAD") ||
        req.path.startsWith("/api") ||
        req.headers.range
      ) {
        return next();
      }
      const acceptEncoding = String(req.headers["accept-encoding"] || "");
      if (!acceptEncoding.includes("gzip")) {
        return next();
      }
      const ext = path.extname(req.path).toLowerCase();
      const contentType = COMPRESSIBLE_EXT[ext];
      if (!contentType) {
        return next();
      }
      const relPath = req.path.replace(/^\/+/, "");
      const resolved = path.resolve(distDir, relPath);
      if (!resolved.startsWith(distDir + path.sep) && resolved !== distIndex) {
        return next();
      }
      try {
        const stat = fs.statSync(resolved);
        if (!stat.isFile()) return next();
        const immutable = HASHED_ASSET_RE.test(req.path);
        let entry = gzipCache.get(resolved);
        if (!entry || entry.mtimeMs !== stat.mtimeMs) {
          const raw = fs.readFileSync(resolved);
          entry = {
            data: zlib.gzipSync(raw, { level: 6 }),
            mtimeMs: stat.mtimeMs,
            contentType,
            immutable,
          };
          gzipCache.set(resolved, entry);
        }
        res.setHeader("Content-Type", entry.contentType);
        res.setHeader("Content-Encoding", "gzip");
        res.setHeader("Vary", "Accept-Encoding");
        res.setHeader(
          "Cache-Control",
          immutable ? "public, max-age=31536000, immutable" : "no-cache"
        );
        res.setHeader("Content-Length", String(entry.data.length));
        if (req.method === "HEAD") return res.status(200).end();
        return res.status(200).send(entry.data);
      } catch {
        return next();
      }
    });

    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, "/");
          if (normalized.endsWith("/index.html")) {
            res.setHeader("Cache-Control", "no-cache");
          } else if (/\/assets\/.+-[A-Za-z0-9_-]{6,}\.(js|mjs|css)$/.test(normalized)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      })
    );
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api")) return next();
      res.setHeader("Cache-Control", "no-cache");
      return res.sendFile(distIndex);
    });
  } else {
    // Setup Vite middleware with HMR disabled to avoid WebSocket disconnects in iframe/proxy
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  server.requestTimeout = 300000;
  server.headersTimeout = 65000;
  server.keepAliveTimeout = 65000;
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    try {
      const url = new URL(request.url || "", `http://${request.headers.host || "localhost"}`);
      if (url.pathname === "/api/live" || url.pathname === "/live") {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit("connection", ws, request);
        });
      }
    } catch (e) {
      console.warn("WebSocket upgrade handling error:", e);
    }
  });

  wss.on("connection", async (clientWs, req) => {
    try {
      const effectiveKey = extractEffectiveApiKey(req as any);
      const effectiveAi = getEffectiveAi(effectiveKey);

      let session: any = null;
      try {
        session = await effectiveAi.live.connect({
          model: "gemini-3.8-live",
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
            },
            systemInstruction: "Tu es l'assistant vocal intelligent et dynamique du studio RidiaLArt & VoxArt. Réponds de façon concise, créative et vivante.",
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              try {
                if (clientWs.readyState !== WebSocket.OPEN) return;
                for (const part of message.serverContent?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                  }
                  if (part.text) {
                    clientWs.send(JSON.stringify({ text: part.text }));
                  }
                }
                if (message.serverContent?.interrupted) {
                  clientWs.send(JSON.stringify({ interrupted: true }));
                }
              } catch (e) {
                console.warn("Live API websocket message send error:", e);
              }
            },
            onclose: () => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.close();
              }
            },
            onerror: (err) => {
              console.warn("Live API session error:", err);
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ error: err?.message || "Live API error" }));
              }
            }
          },
        });
      } catch (liveInitErr: any) {
        console.warn("Failed to connect to Gemini Live session:", liveInitErr?.message || liveInitErr);
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ error: "Impossible d'initialiser la session Live API Gemini." }));
          clientWs.close();
        }
        return;
      }

      clientWs.on("message", async (data) => {
        try {
          const parsed = JSON.parse(data.toString());
          if (parsed.audio && session) {
            session.sendRealtimeInput({
              audio: { data: parsed.audio, mimeType: "audio/pcm;rate=16000" },
            });
          } else if (parsed.text && session) {
            session.send({
              clientContent: {
                turns: [{ role: "user", parts: [{ text: parsed.text }] }],
                turnComplete: true,
              },
            });
          }
        } catch (msgErr) {
          console.warn("Live API client message parsing error:", msgErr);
        }
      });

      clientWs.on("close", () => {
        try {
          if (session?.close) session.close();
        } catch {}
      });
    } catch (connErr) {
      console.warn("WebSocket Live connection error:", connErr);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close();
      }
    }
  });

  server.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
