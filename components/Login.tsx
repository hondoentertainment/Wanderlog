import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Button } from './Button';

interface LoginProps {
    onClose: () => void;
}

export const Login: React.FC<LoginProps> = ({ onClose }) => {
    const { signInWithGoogle, signInWithApple, signInWithEmail, registerWithEmail, resetPassword, user } = useAuth();
    const appleSignInEnabled = import.meta.env.VITE_ENABLE_APPLE_SIGNIN === 'true';
    
    const [isSignUp, setIsSignUp] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [localLoading, setLocalLoading] = useState(false);

    useEffect(() => {
        if (user) onClose();
    }, [user, onClose]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLocalLoading(true);
        try {
            if (isSignUp) {
                await registerWithEmail(email, password);
            } else {
                await signInWithEmail(email, password);
            }
        } catch (error) {
            // Error handling is managed by AuthContext toasts, but we catch it here to stop the spinner
        } finally {
            setLocalLoading(false);
        }
    };

    const handleGoogleAuth = async () => {
        setLocalLoading(true);
        try {
            await signInWithGoogle();
        } catch (error) {
        } finally {
            setLocalLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/80 overflow-y-auto">
            <div
                role="dialog"
                aria-modal="true"
                aria-label={isSignUp ? 'Create an account' : 'Sign in'}
                className="relative max-w-md w-full bg-[#1b2228] p-6 sm:p-8 rounded-2xl border border-[#2c3440] shadow-2xl"
            >
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="absolute top-4 right-4 w-10 h-10 text-[#9ab] hover:text-white"
                >
                    <i className="fas fa-times" aria-hidden="true"></i>
                </button>
                <div className="mb-6 pr-10">
                    <h2 className="text-2xl font-black text-white tracking-tight mb-2">
                        {isSignUp ? 'Create your account' : 'Sign in'}
                    </h2>
                    <p className="text-[#9ab] text-sm">
                        Keeps your places on every device and adds photos, sharing and squad chat. Places you logged here come with you.
                    </p>
                </div>

                <div className="space-y-6">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="space-y-3 relative text-left">
                            <label htmlFor="sign-in-email" className="text-xs font-bold text-[#9ab] pl-1">Email</label>
                            <div className="relative">
                                <i className="fas fa-envelope absolute left-4 top-1/2 -translate-y-1/2 text-[#9ab]"></i>
                                <input
                                    id="sign-in-email"
                                    type="email"
                                    autoComplete="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full bg-[#14181c] pl-10 pr-4 py-3 rounded-xl border border-[#2c3440] text-sm text-white outline-none focus:border-[#00e054] focus:ring-1 focus:ring-[#00e054] transition-all placeholder:text-[#9ab]"
                                    placeholder="Enter your email"
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-3 relative text-left mb-6">
                            <label htmlFor="sign-in-password" className="text-xs font-bold text-[#9ab] pl-1">Password</label>
                            <div className="relative">
                                <i className="fas fa-lock absolute left-4 top-1/2 -translate-y-1/2 text-[#9ab]"></i>
                                <input
                                    id="sign-in-password"
                                    type="password"
                                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                                    minLength={6}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full bg-[#14181c] pl-10 pr-4 py-3 rounded-xl border border-[#2c3440] text-sm text-white outline-none focus:border-[#40bcf4] focus:ring-1 focus:ring-[#40bcf4] transition-all placeholder:text-[#9ab]"
                                    placeholder="Enter your password"
                                    required
                                />
                            </div>
                        </div>

                        <Button 
                            type="submit" 
                            variant="primary" 
                            className="w-full py-4 text-sm tracking-widest shadow-[0_0_15px_rgba(0,224,84,0.2)]"
                            isLoading={localLoading}
                        >
                            {isSignUp ? 'Create account' : 'Sign in'}
                        </Button>
                    </form>

                    <div className="relative py-2">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-[#2c3440]"></div>
                        </div>
                        <div className="relative flex justify-center text-sm">
                            <span className="px-4 bg-[#1b2228] text-[#9ab] font-black tracking-widest text-xs uppercase">Or</span>
                        </div>
                    </div>

                    <button
                        onClick={handleGoogleAuth}
                        disabled={localLoading}
                        className="w-full bg-white text-[#14181c] font-bold py-3.5 px-6 rounded-xl hover:bg-gray-100 transition-all transform hover:scale-[1.02] flex items-center justify-center gap-3 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <i className="fab fa-google" aria-hidden="true"></i>
                        Continue with Google
                    </button>

                    {appleSignInEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setLocalLoading(true);
                          signInWithApple().finally(() => setLocalLoading(false));
                        }}
                        disabled={localLoading}
                        data-testid="sign-in-apple"
                        className="w-full bg-[#14181c] text-white font-bold py-3.5 px-6 rounded-xl border border-[#2c3440] hover:border-white transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                      >
                        <i className="fab fa-apple text-xl" />
                        Continue with Apple
                      </button>
                    )}

                    <div className="pt-4 mt-4 border-t border-[#2c3440] flex justify-between gap-4">
                        {!isSignUp && (
                            <button
                                type="button"
                                disabled={!email}
                                onClick={() => void resetPassword(email)}
                                className="text-[#9ab] hover:text-white transition-colors text-xs font-bold disabled:opacity-50"
                            >
                                Forgot password?
                            </button>
                        )}
                        <button 
                            onClick={() => setIsSignUp(!isSignUp)}
                            className="text-[#9ab] hover:text-white transition-colors text-xs font-bold"
                            type="button"
                        >
                            {isSignUp ? 'Already have an account? Log in' : 'New here? Create an account'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
