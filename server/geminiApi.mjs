import { GoogleGenAI } from '@google/genai';

const MAX_BODY_BYTES = 15 * 1024 * 1024; // 15 MB limit for two base64 images + prompt
const MAX_PROMPT_LENGTH = 20000;
const GENERATION_TIMEOUT_MS = 60000;
const IMAGE_DATA_URL_REGEX = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/;

const sendJson = (res, statusCode, payload) => {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
};

const readJsonBody = (req, maxBytes) => {
  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        req.destroy();
        const err = new Error('PAYLOAD_TOO_LARGE');
        err.code = 'PAYLOAD_TOO_LARGE';
        reject(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        if (!raw.trim()) {
          resolve({});
          return;
        }
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('INVALID_JSON');
        err.code = 'INVALID_JSON';
        reject(err);
      }
    });

    req.on('error', (err) => {
      reject(err);
    });
  });
};

const base64ToGenerativePart = (data, fieldName) => {
  if (typeof data !== 'string') {
    throw Object.assign(new Error(`Formato de imagen inválido en ${fieldName}.`), { statusCode: 400 });
  }
  const match = data.match(IMAGE_DATA_URL_REGEX);
  if (!match) {
    throw Object.assign(
      new Error(`Formato de imagen base64 inválido en ${fieldName}. Solo se permiten JPEG, PNG o WebP.`),
      { statusCode: 400 }
    );
  }
  return {
    inlineData: {
      mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
      data: match[2].replace(/\s+/g, ''),
    },
  };
};

const handleGenerateImage = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Método no permitido. Usa POST.' });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req, MAX_BODY_BYTES);
  } catch (err) {
    if (err?.code === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Las imágenes enviadas son demasiado grandes.' });
      return;
    }
    sendJson(res, 400, { error: 'Cuerpo JSON inválido.' });
    return;
  }

  const { prompt, manImageBase64, womanImageBase64 } = body ?? {};

  if (typeof prompt !== 'string' || !prompt.trim()) {
    sendJson(res, 400, { error: 'El prompt es obligatorio.' });
    return;
  }

  if (prompt.length > MAX_PROMPT_LENGTH) {
    sendJson(res, 400, { error: 'El prompt excede la longitud máxima permitida.' });
    return;
  }

  let manImagePart;
  let womanImagePart;
  try {
    manImagePart = base64ToGenerativePart(manImageBase64, 'manImageBase64');
    womanImagePart = base64ToGenerativePart(womanImageBase64, 'womanImageBase64');
  } catch (err) {
    sendJson(res, err.statusCode || 400, { error: err.message });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    sendJson(res, 503, {
      code: 'SERVICE_UNCONFIGURED',
      error: 'El servicio de generación no está configurado en el servidor (falta GEMINI_API_KEY).',
    });
    return;
  }

  let timeoutId;
  try {
    const ai = new GoogleGenAI({ apiKey });

    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error('TIMEOUT')), GENERATION_TIMEOUT_MS);
    });

    const generationPromise = ai.models.generateContent({
      model: 'gemini-3.1-flash-image-preview',
      contents: {
        parts: [{ text: prompt }, manImagePart, womanImagePart],
      },
      config: {
        imageConfig: {
          aspectRatio: '9:16',
        },
      },
    });

    const response = await Promise.race([generationPromise, timeoutPromise]);

    const imagePart = response.candidates?.[0]?.content?.parts?.find((part) => part.inlineData);
    if (imagePart?.inlineData?.data && imagePart.inlineData.mimeType) {
      sendJson(res, 200, {
        imageUrl: `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`,
      });
      return;
    }

    const finishReason = String(response.candidates?.[0]?.finishReason || 'Desconocida');
    console.warn('[gemini-api] Razón de finalización sin imagen:', finishReason);

    if (
      finishReason.includes('SAFETY') ||
      finishReason.includes('PROHIBITED') ||
      finishReason.includes('RECITATION')
    ) {
      sendJson(res, 422, {
        code: 'SAFETY_BLOCKED',
        error:
          'El sistema de IA bloqueó la solicitud por políticas de seguridad o contenido. Intenta con una pose o descripción menos sugerente.',
      });
      return;
    }

    sendJson(res, 502, {
      code: 'NO_IMAGE_RETURNED',
      error: `El modelo no generó una imagen (Razón: ${finishReason}).`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? '');

    if (message === 'TIMEOUT') {
      console.warn('[gemini-api] Tiempo de espera agotado al generar imagen.');
      sendJson(res, 504, {
        code: 'TIMEOUT',
        error: 'La solicitud tardó demasiado tiempo (Tiempo de espera agotado). Intenta de nuevo.',
      });
      return;
    }

    if (message.includes('API key not valid') || message.includes('API_KEY_INVALID')) {
      console.warn('[gemini-api] GEMINI_API_KEY inválida en el servidor.');
      sendJson(res, 502, {
        code: 'API_KEY_INVALID',
        error: 'La API Key de Gemini configurada en el servidor no es válida.',
      });
      return;
    }

    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      const isFreeTierZeroQuota =
        /limit:\s*0\b/i.test(message) && /free_tier|Free Tier/i.test(message);

      if (isFreeTierZeroQuota) {
        console.warn('[gemini-api] Cuota gratuita 0 para generación de imágenes (requiere facturación activa).');
        sendJson(res, 402, {
          code: 'QUOTA_FREE_TIER_UNAVAILABLE',
          error:
            'La clave de Gemini actual está en el plan gratuito (cuota 0 para generación de imágenes). Habilita la facturación en Google AI Studio / Google Cloud o configura una GEMINI_API_KEY con facturación activa en los secretos del proyecto.',
        });
        return;
      }

      console.warn('[gemini-api] Límite temporal de solicitudes (429) alcanzado.');
      sendJson(res, 429, {
        code: 'RATE_LIMITED',
        error: 'Se alcanzó el límite temporal de solicitudes. Espera unos segundos e intenta de nuevo.',
      });
      return;
    }

    console.error('[gemini-api] Error inesperado en generación de imagen:', message.slice(0, 300));
    sendJson(res, 500, {
      code: 'INTERNAL_ERROR',
      error: 'Ocurrió un error al generar la imagen en el servidor. Intenta de nuevo.',
    });
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
};

export const handleApiRequest = async (req, res) => {
  const rawUrl = req.url || '/';
  const pathname = rawUrl.split('?')[0];

  if (!pathname.startsWith('/api/')) {
    return false;
  }

  if (pathname === '/api/health') {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      sendJson(res, 405, { error: 'Método no permitido.' });
      return true;
    }
    sendJson(res, 200, {
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
    return true;
  }

  if (pathname === '/api/generate-image') {
    await handleGenerateImage(req, res);
    return true;
  }

  sendJson(res, 404, { error: 'Ruta de API no encontrada.' });
  return true;
};
