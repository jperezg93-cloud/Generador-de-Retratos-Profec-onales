
import React, { useState, useEffect } from 'react';
import { ImageUploader } from './components/ImageUploader';
import { StyleSelector } from './components/StyleSelector';
import { PoseSelector } from './components/PoseSelector';
import { GenerateButton } from './components/GenerateButton';
import { GeneratedImageDisplay } from './components/GeneratedImageDisplay';
import { BottomNav } from './components/BottomNav';
import { Toast, ToastType } from './components/Toast';
import { STYLES, POSES_DATA, MASTER_DIRECTIVE } from './constants';
import * as geminiService from './services/geminiService';
import { motion, AnimatePresence } from 'framer-motion';

export interface GeneratedResult {
    url: string;
    label: string;
    style: string;
}

const App: React.FC = () => {
    const [serverStatus, setServerStatus] = useState<geminiService.ServerHealthStatus | null>(null);
    const [manImage, setManImage] = useState<string | null>(null);
    const [womanImage, setWomanImage] = useState<string | null>(null);
    const [selectedStyle, setSelectedStyle] = useState<string>(STYLES[0].name);
    const [selectedPose, setSelectedPose] = useState<string>(POSES_DATA[0].name);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [generatedImages, setGeneratedImages] = useState<GeneratedResult[]>([]);
    const [loadingMessage, setLoadingMessage] = useState<string>('');
    const [activeTab, setActiveTab] = useState<'home' | 'settings'>('home');
    const [toast, setToast] = useState<{ message: string, type: ToastType } | null>(null);

    useEffect(() => {
        let active = true;
        geminiService.checkServerStatus().then((status) => {
            if (active) {
                setServerStatus(status);
            }
        });
        return () => {
            active = false;
        };
    }, [activeTab]);

    const showToast = (message: string, type: ToastType) => {
        setToast({ message, type });
    };

    const isGenerateDisabled = !manImage || !womanImage;

    const executeGeneration = async () => {
        if (isGenerateDisabled) {
            return;
        }
        
        setIsLoading(true);
        setError(null);
        setGeneratedImages([]);
        
        const poseData = POSES_DATA.find(p => p.name === selectedPose);
        if (!poseData) {
            setError("Error interno: Pose seleccionada no encontrada.");
            setIsLoading(false);
            return;
        }

        const promptTemplate = (styleDesc: string) => `${MASTER_DIRECTIVE}\n\n--- ESTILO VISUAL ---\n${styleDesc}\n\n--- POSE ESPECÍFICA ---\n${poseData.description}`;

        const getVariationStyle = (styleName: string): { name: string, description: string } => {
            let variationName = '';
            switch (styleName) {
                case 'Natural': variationName = 'Ultra Natural'; break;
                case 'Ultrarealista': variationName = 'Hiperrealista'; break;
                case 'FLUX': variationName = 'Flux 2.0 Natural'; break;
                case 'Profesional': variationName = 'Clave Baja'; break;
                default: variationName = 'Ultra Natural'; 
            }
            const originalStyle = STYLES.find(s => s.name === styleName);
            return { name: variationName, description: originalStyle?.description || STYLES[0].description };
        };

        const mainStyle = STYLES.find(s => s.name === selectedStyle);
        if (!mainStyle) {
            setError("Estilo principal no encontrado.");
            setIsLoading(false);
            return;
        }

        const variationStyle = getVariationStyle(mainStyle.name);
        const mainPrompt = promptTemplate(mainStyle.description);
        const variationPrompt = promptTemplate(variationStyle.description);

        const errors: string[] = [];
        const savedImages: GeneratedResult[] = [];

        try {
            setLoadingMessage(`Generando imagen principal (${mainStyle.name})...`);
            let abortVariation = false;

            try {
                const mainUrl = await geminiService.generateImage(mainPrompt, manImage!, womanImage!);
                savedImages.push({ url: mainUrl, label: 'Resultado Principal', style: mainStyle.name });
                setGeneratedImages([...savedImages]);
            } catch (err: unknown) {
                const message = err instanceof Error ? err.message : 'Error desconocido';
                errors.push(message);
                if (err instanceof geminiService.GenerationError && err.isFatalQuotaOrConfigError) {
                    abortVariation = true;
                }
            }

            if (!abortVariation) {
                try {
                    setLoadingMessage(`Creando variación (${variationStyle.name})...`);
                    const variationUrl = await geminiService.generateImage(variationPrompt, manImage!, womanImage!);
                    savedImages.push({ url: variationUrl, label: 'Variación', style: variationStyle.name });
                    setGeneratedImages([...savedImages]);
                } catch (err: unknown) {
                    const message = err instanceof Error ? err.message : 'Error desconocido';
                    if (!errors.includes(message)) {
                        errors.push(message);
                    }
                }
            }

            if (errors.length > 0) {
                if (savedImages.length === 0) {
                    setError(errors.join('\n'));
                } else {
                    showToast("Una de las imágenes no pudo generarse.", "error");
                }
            }

        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Error desconocido';
            setError(`Error inesperado: ${message}`);
        } finally {
            setIsLoading(false);
            setLoadingMessage('');
        }
    };

    return (
        <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-purple-950 to-black text-gray-200 font-sans selection:bg-indigo-500 selection:text-white pb-20 lg:pb-0 relative overflow-x-hidden">
            
            {/* Mesh Gradient Orbs */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-indigo-600/20 blur-[120px] mix-blend-screen animate-blob"></div>
                <div className="absolute top-[20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-purple-600/20 blur-[120px] mix-blend-screen animate-blob animation-delay-2000"></div>
                <div className="absolute bottom-[-20%] left-[20%] w-[60%] h-[60%] rounded-full bg-pink-600/20 blur-[120px] mix-blend-screen animate-blob animation-delay-4000"></div>
            </div>

            <div className="container mx-auto px-4 py-6 max-w-7xl relative z-10 pb-24">
                
                {/* Header Glassmorphism */}
                <header className="text-center mb-8 pb-6 border-b border-white/10 relative">
                    <h1 className="relative text-5xl md:text-6xl font-display font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-indigo-300 via-purple-300 to-pink-300 drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">
                        RETRATO<span className="text-white/80">.AI</span>
                    </h1>
                    <p className="mt-2 text-indigo-200/60 font-light tracking-widest uppercase text-xs md:text-sm">Estudio Fotográfico Virtual</p>
                </header>
                
                <AnimatePresence mode="wait">
                    {activeTab === 'home' && (
                        <motion.main 
                            key="home"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.3 }}
                            className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10"
                        >
                            {/* Columna Izquierda: Controles (Glassmorphism) */}
                        <div className="lg:col-span-5 flex flex-col gap-6">
                            
                            {/* Panel de Subida */}
                            <div className="grid grid-cols-2 gap-3 md:gap-4">
                               <ImageUploader label="Hombre" onImageUpload={setManImage} image={manImage} isGenerating={isLoading} />
                               <ImageUploader label="Mujer" onImageUpload={setWomanImage} image={womanImage} isGenerating={isLoading} />
                            </div>

                             {/* Panel de Configuración */}
                             <div className="bg-white/5 backdrop-blur-xl border border-white/10 p-5 md:p-6 rounded-2xl shadow-[0_8px_32px_0_rgba(0,0,0,0.37)] ring-1 ring-white/5 relative overflow-hidden">
                                <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-purple-500/5 pointer-events-none"></div>
                                <div className="space-y-6 md:space-y-8 relative z-10">
                                    <StyleSelector selectedStyle={selectedStyle} onStyleChange={setSelectedStyle} />
                                    <div className="w-full h-px bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
                                    <PoseSelector selectedPose={selectedPose} onPoseChange={setSelectedPose} />
                                </div>
                            </div>
                        </div>

                        {/* Columna Derecha: Generación y Resultados */}
                        <div className="lg:col-span-7 flex flex-col items-center gap-6 lg:mt-0">
                             
                             {/* Área de Botón Flotante en Móvil (Sticky) / Fijo en Desktop */}
                             <div className="w-full sticky top-4 z-30 flex justify-center">
                                 <div className="w-full max-w-md shadow-2xl rounded-2xl">
                                    <GenerateButton onClick={executeGeneration} isLoading={isLoading} disabled={isGenerateDisabled} />
                                 </div>
                             </div>

                              {error && (
                                <div className="w-full bg-red-500/10 backdrop-blur-md border border-red-500/50 text-red-200 px-6 py-4 rounded-xl text-center shadow-[0_0_20px_rgba(239,68,68,0.2)] animate-fadeIn">
                                    <p className="font-bold mb-1">⚠️ Error de Generación</p>
                                    <p className="text-sm opacity-80 whitespace-pre-line">{error}</p>
                                </div>
                            )}

                            <GeneratedImageDisplay 
                                generatedImages={generatedImages} 
                                isLoading={isLoading}
                                loadingMessage={loadingMessage}
                                onShowToast={showToast}
                            />
                        </div>
                        </motion.main>
                    )}

                    {activeTab === 'settings' && (
                        <motion.main 
                            key="settings"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.3 }}
                            className="w-full max-w-md mx-auto mt-8 bg-white/5 backdrop-blur-xl border border-white/10 p-6 rounded-2xl"
                        >
                            <h2 className="text-xl font-display font-bold text-white mb-6">Ajustes</h2>
                            
                            <div className="space-y-4">
                                <div className="w-full py-3.5 px-4 bg-white/5 border border-white/10 rounded-xl flex justify-between items-center">
                                    <div>
                                        <p className="text-sm font-medium text-white">Servicio de Gemini IA</p>
                                        <p className="text-xs text-indigo-200/60 mt-0.5">
                                            Gestionado en el servidor. No necesitas ingresar una clave personal.
                                        </p>
                                    </div>
                                    <span
                                        className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ml-3 ${
                                            serverStatus === null
                                                ? 'bg-white/10 text-gray-300'
                                                : serverStatus.ok && serverStatus.configured
                                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                        }`}
                                    >
                                        {serverStatus === null
                                            ? 'Verificando...'
                                            : serverStatus.ok && serverStatus.configured
                                                ? 'Activo'
                                                : 'Sin configurar'}
                                    </span>
                                </div>
                            </div>
                        </motion.main>
                    )}
                </AnimatePresence>
            </div>

            <BottomNav activeTab={activeTab} onChange={setActiveTab} />
            <AnimatePresence>
                {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
            </AnimatePresence>
        </div>
    );
};

export default App;
