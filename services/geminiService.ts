const REQUEST_TIMEOUT_MS = 65000;

export interface ServerHealthStatus {
    ok: boolean;
    configured: boolean;
}

export class GenerationError extends Error {
    readonly status?: number;
    readonly code?: string;

    constructor(message: string, status?: number, code?: string) {
        super(message);
        this.name = 'GenerationError';
        this.status = status;
        this.code = code;
    }

    get isFatalQuotaOrConfigError(): boolean {
        return (
            this.code === 'QUOTA_FREE_TIER_UNAVAILABLE' ||
            this.code === 'API_KEY_INVALID' ||
            this.code === 'SERVICE_UNCONFIGURED' ||
            this.code === 'RATE_LIMITED' ||
            this.status === 402 ||
            this.status === 429 ||
            this.status === 503
        );
    }
}

export const checkServerStatus = async (): Promise<ServerHealthStatus> => {
    try {
        const response = await fetch('/api/health', {
            method: 'GET',
            headers: { Accept: 'application/json' },
        });
        if (!response.ok) {
            return { ok: false, configured: false };
        }
        const data = await response.json();
        return {
            ok: Boolean(data?.ok),
            configured: Boolean(data?.configured),
        };
    } catch {
        return { ok: false, configured: false };
    }
};

export const generateImage = async (
    prompt: string,
    manImageBase64: string,
    womanImageBase64: string
): Promise<string> => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch('/api/generate-image', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
            },
            body: JSON.stringify({
                prompt,
                manImageBase64,
                womanImageBase64,
            }),
            signal: controller.signal,
        });

        let payload: { imageUrl?: string; error?: string; code?: string } | null = null;
        try {
            payload = await response.json();
        } catch {
            payload = null;
        }

        if (!response.ok) {
            throw new GenerationError(
                payload?.error ||
                    `Error del servidor (${response.status}) al generar la imagen.`,
                response.status,
                payload?.code
            );
        }

        if (!payload?.imageUrl || typeof payload.imageUrl !== 'string') {
            throw new GenerationError(
                'La respuesta del servidor no incluyó una imagen válida.',
                response.status,
                'INVALID_RESPONSE'
            );
        }

        return payload.imageUrl;
    } catch (error: unknown) {
        if (error instanceof DOMException && error.name === 'AbortError') {
            throw new GenerationError(
                'La solicitud tardó demasiado tiempo (Tiempo de espera agotado). Intenta de nuevo.',
                504,
                'TIMEOUT'
            );
        }

        if (error instanceof GenerationError) {
            throw error;
        }

        if (error instanceof Error) {
            throw new GenerationError(error.message);
        }

        throw new GenerationError('Error desconocido en el servicio de generación.');
    } finally {
        window.clearTimeout(timeoutId);
    }
};
