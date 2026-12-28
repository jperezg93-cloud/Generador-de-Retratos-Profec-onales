import React from 'react';
import { Home, Settings } from 'lucide-react';
import { motion } from 'framer-motion';

interface BottomNavProps {
    activeTab: 'home' | 'settings';
    onChange: (tab: 'home' | 'settings') => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onChange }) => {
    const tabs = [
        { id: 'home', icon: Home, label: 'Crear' },
        { id: 'settings', icon: Settings, label: 'Ajustes' },
    ] as const;

    return (
        <div className="fixed bottom-0 left-0 w-full z-40 bg-[#0f172a]/95 backdrop-blur-2xl border-t border-white/10" style={{ paddingBottom: 'calc(var(--safe-area-inset-bottom) + 12px)' }}>
            <div className="flex justify-around items-center h-16 px-4">
                {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                        <motion.button
                            whileTap={{ scale: 0.9 }}
                            key={tab.id}
                            onClick={() => onChange(tab.id)}
                            className={`flex flex-col items-center justify-center w-16 h-full relative ${isActive ? 'text-indigo-400' : 'text-gray-500 hover:text-gray-400'}`}
                        >
                            {isActive && (
                                <motion.div
                                    layoutId="nav-indicator"
                                    className="absolute -top-[1px] w-8 h-[2px] bg-indigo-500 rounded-full shadow-[0_0_10px_rgba(99,102,241,0.8)]"
                                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                                />
                            )}
                            <Icon className={`w-6 h-6 mb-1 ${isActive ? 'drop-shadow-[0_0_8px_rgba(99,102,241,0.5)]' : ''}`} />
                            <span className="text-[10px] font-medium tracking-wide">{tab.label}</span>
                        </motion.button>
                    );
                })}
            </div>
        </div>
    );
};
