
import React, { useState } from 'react';
import { DownloadIcon } from './icons/DownloadIcon';
import { Share2, X } from 'lucide-react';
import { ToastType } from './Toast';
import { motion, AnimatePresence } from 'framer-motion';

interface GeneratedResult {
    url: string;
    label: string;
    style: string;
}

interface GeneratedImageDisplayProps {
    generatedImages: GeneratedResult[];
    isLoading: boolean;
    loadingMessage?: string;
    onShowToast: (message: string, type: ToastType) => void;
}

const SkeletonLoader: React.FC<{ count: number }> = ({ count }) => (
    <>
        {Array.from({ length: count }).map((_, index) => (
            <div key={index} className="bg-white/5 backdrop-blur-md border border-white/10 p-4 rounded-2xl shadow-xl w-full max-w-md relative overflow-hidden">
                 <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent animate-shimmer transform -skew-x-12"></div>
                <div className="aspect-[9/16] bg-black/20 rounded-xl mb-4"></div>
                <div className="h-6 bg-white/5 rounded-full w-3/4 mx-auto mb-2"></div>
                <div className="h-4 bg-white/5 rounded-full w-1/2 mx-auto"></div>
            </div>
        ))}
    </>
);

export const GeneratedImageDisplay: React.FC<GeneratedImageDisplayProps> = ({ generatedImages, isLoading, loadingMessage, onShowToast }) => {
    const [selectedImage, setSelectedImage] = useState<GeneratedResult | null>(null);
    
    const handleSave = async (url: string, filename: string) => {
        try {
            // Fallback for web
            const a = document.createElement('a');
            a.href = url;
            a.download = `${filename}.png`;
            a.click();
            onShowToast('Descarga iniciada', 'success');
        } catch (error) {
            console.error('Error saving file', error);
            onShowToast('No se pudo descargar la imagen', 'error');
        }
    };

    const handleShare = async (url: string, title: string) => {
        try {
            if (navigator.share) {
                const response = await fetch(url);
                const blob = await response.blob();
                const file = new File([blob], `${title}.png`, { type: 'image/png' });
                await navigator.share({
                    title: title,
                    text: '¡Mira este retrato generado con IA!',
                    files: [file]
                });
            } else {
                // Fallback: Copy to clipboard or just download
                onShowToast('Tu navegador no soporta compartir archivos directamente.', 'info');
                handleSave(url, title);
            }
        } catch (error) {
            console.error('Error sharing', error);
            onShowToast('No se pudo compartir la imagen.', 'error');
        }
    };

    if (isLoading) {
        return (
            <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="w-full flex flex-col items-center gap-6"
            >
                <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-8 justify-items-center">
                    <SkeletonLoader count={2} />
                </div>
                {loadingMessage && (
                    <div className="bg-indigo-500/10 border border-indigo-500/20 px-6 py-2 rounded-full backdrop-blur-md">
                         <p className="text-indigo-300 text-sm font-medium animate-pulse">{loadingMessage}</p>
                    </div>
                )}
            </motion.div>
        );
    }
    
    if (generatedImages.length === 0) {
        return (
            <motion.div 
                initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                className="w-full h-64 flex flex-col items-center justify-center text-center p-8 bg-white/5 backdrop-blur-sm border border-white/5 rounded-3xl border-dashed"
            >
                <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4 text-gray-600">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
                    </svg>
                </div>
                <p className="text-gray-400 font-medium">Tus retratos aparecerán aquí</p>
                <p className="text-gray-600 text-sm mt-1">Sube las fotos y selecciona un estilo para empezar.</p>
            </motion.div>
        );
    }

    return (
        <>
            <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-8 items-start justify-items-center animate-fadeIn">
                {generatedImages.map((image, index) => {
                    const filename = `${image.label.replace(/\s+/g, '_')}-${image.style}`;
                    return (
                    <motion.div 
                        key={index} 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                        whileHover={{ y: -5, scale: 1.02 }}
                        onClick={() => setSelectedImage(image)}
                        className="bg-white/5 backdrop-blur-xl border border-white/10 p-4 rounded-3xl shadow-2xl w-full max-w-md group hover:border-indigo-500/30 transition-all duration-300 cursor-pointer"
                    >
                        <div className="relative overflow-hidden rounded-2xl">
                            <motion.img 
                                layoutId={`generated-img-${index}`}
                                src={image.url} 
                                alt={image.label} 
                                className="w-full aspect-[9/16] object-cover transition-transform duration-700 group-hover:scale-105" 
                            />
                            
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-end justify-center pb-8 gap-4">
                                <motion.button 
                                    whileHover={{ scale: 1.1 }}
                                    whileTap={{ scale: 0.9 }}
                                    onClick={(e) => { e.stopPropagation(); handleSave(image.url, filename); }}
                                    title="Guardar en Galería"
                                    className="p-4 bg-indigo-600 rounded-full text-white shadow-lg shadow-indigo-600/40 hover:bg-indigo-500 transform translate-y-4 group-hover:translate-y-0 transition-all duration-300"
                                >
                                    <DownloadIcon className="w-6 h-6" />
                                </motion.button>
                                <motion.button 
                                    whileHover={{ scale: 1.1 }}
                                    whileTap={{ scale: 0.9 }}
                                    onClick={(e) => { e.stopPropagation(); handleShare(image.url, image.label); }}
                                    title="Compartir"
                                    className="p-4 bg-pink-600 rounded-full text-white shadow-lg shadow-pink-600/40 hover:bg-pink-500 transform translate-y-4 group-hover:translate-y-0 transition-all duration-300 delay-75"
                                >
                                    <Share2 className="w-6 h-6" />
                                </motion.button>
                            </div>
                        </div>
                        <div className="mt-4 text-center">
                            <p className="font-bold text-white text-lg">{image.label}</p>
                            <p className="text-indigo-300/70 text-sm font-medium tracking-wide uppercase">{image.style}</p>
                        </div>
                    </motion.div>
                )})}
            </div>

            {/* Immersive Viewer */}
            <AnimatePresence>
                {selectedImage && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-xl flex flex-col"
                    >
                        <div className="flex justify-between items-center p-4 pt-safe">
                            <button onClick={() => setSelectedImage(null)} className="text-white/70 hover:text-white p-2 flex items-center gap-2">
                                <X className="w-6 h-6" /> Cerrar
                            </button>
                        </div>
                        
                        <div className="flex-1 relative flex items-center justify-center p-4 overflow-hidden">
                            <motion.img
                                layoutId={`generated-img-${generatedImages.indexOf(selectedImage)}`}
                                src={selectedImage.url}
                                alt={selectedImage.label}
                                className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
                                drag="y"
                                dragConstraints={{ top: 0, bottom: 0 }}
                                onDragEnd={(_, { offset, velocity }) => {
                                    if (offset.y > 100 || velocity.y > 500) {
                                        setSelectedImage(null);
                                    }
                                }}
                            />
                        </div>

                        <div className="p-6 pb-safe bg-gradient-to-t from-black to-transparent">
                            <div className="flex justify-between items-end mb-4">
                                <div>
                                    <p className="text-indigo-300 text-sm font-bold uppercase tracking-wider">{selectedImage.style}</p>
                                    <p className="text-white/80 text-lg font-medium mt-1">{selectedImage.label}</p>
                                </div>
                            </div>
                            
                            <div className="flex gap-4">
                                <motion.button
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    onClick={() => handleSave(selectedImage.url, `${selectedImage.label.replace(/\s+/g, '_')}-${selectedImage.style}`)}
                                    className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-medium flex justify-center items-center gap-2 transition-colors shadow-lg shadow-indigo-600/20"
                                >
                                    <DownloadIcon className="w-5 h-5" /> Guardar
                                </motion.button>
                                <motion.button
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    onClick={() => handleShare(selectedImage.url, selectedImage.label)}
                                    className="flex-1 py-3 bg-white/10 hover:bg-white/20 text-white rounded-xl font-medium flex justify-center items-center gap-2 transition-colors"
                                >
                                    <Share2 className="w-5 h-5" /> Compartir
                                </motion.button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
};
