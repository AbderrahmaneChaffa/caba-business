import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, Mail, CheckCircle } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { useAuth } from '../../services/auth/AuthContext';

const forgotPasswordSchema = z.object({
  email: z.string().email('Email invalide'),
});

type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

export function ForgotPassword() {
  const navigate = useNavigate();
  const { forgotPassword, isLoading: authLoading } = useAuth();
  const [step, setStep] = useState<'form' | 'success'>('form');
  const [error, setError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string>('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (data: ForgotPasswordFormData) => {
    setError(null);
    try {
      await forgotPassword(data.email);
      setSubmittedEmail(data.email);
      setStep('success');
    } catch (err: any) {
      // Always show success for security (prevent email enumeration)
      setSubmittedEmail(data.email);
      setStep('success');
    }
  };

  if (step === 'success') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-4">
        <div className="w-full max-w-md text-center">
          <div className="w-16 h-16 mx-auto mb-6 bg-profit-100 dark:bg-profit-900/30 rounded-full flex items-center justify-center">
            <CheckCircle className="h-8 w-8 text-profit-600 dark:text-profit-400" />
          </div>
          <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50 mb-2">
            Email envoyé
          </h1>
          <p className="text-neutral-600 dark:text-neutral-400 mb-6">
            Si l'email <strong>{submittedEmail}</strong> existe dans notre système,
            vous recevrez un lien pour réinitialiser votre mot de passe.
          </p>
          <div className="space-y-3">
            <Button variant="primary" onClick={() => navigate('/login')}>
              Retour à la connexion
            </Button>
            <Button variant="ghost" onClick={() => { setStep('form'); setError(null); }}>
              Renvoyer l'email
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-500 flex items-center justify-center">
              <svg className="h-6 w-6 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                <line x1="12" y1="22.08" x2="12" y2="12" />
              </svg>
            </div>
            <span className="text-xl font-bold text-neutral-900 dark:text-neutral-50">Caba Business</span>
          </Link>
          <p className="text-neutral-500 dark:text-neutral-400 mt-2">Réinitialiser votre mot de passe</p>
        </div>

        {/* Form */}
        <div className="card">
          <div className="card-content space-y-6">
            {error && (
              <div className="bg-loss-50 border border-loss-200 text-loss-700 px-4 py-3 rounded-lg text-sm" role="alert">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              <div className="space-y-2">
                <label htmlFor="email" className="label">Email</label>
                <div className="relative">
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    {...register('email')}
                    className={`input pl-10 ${errors.email ? 'input-error' : ''}`}
                    placeholder="vous@exemple.com"
                    disabled={isSubmitting || authLoading}
                  />
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-neutral-400" />
                </div>
                {errors.email && (
                  <p className="form-field-error">{errors.email.message}</p>
                )}
              </div>

              <p className="text-sm text-neutral-500 dark:text-neutral-400 text-center">
                Nous vous enverrons un lien pour réinitialiser votre mot de passe.
              </p>

              <Button
                type="submit"
                variant="primary"
                fullWidth
                loading={isSubmitting || authLoading}
                size="lg"
              >
                {isSubmitting ? 'Envoi...' : 'Envoyer le lien de réinitialisation'}
              </Button>
            </form>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-neutral-200 dark:border-neutral-700" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white dark:bg-neutral-900 text-neutral-500 dark:text-neutral-400">Vous vous souvenez ?</span>
              </div>
            </div>

            <div className="text-center">
              <Link to="/login" className="font-medium text-teal-600 hover:text-teal-500 dark:text-teal-400">
                Retour à la connexion
              </Link>
            </div>
          </div>

          {/* Footer */}
          <p className="text-center text-xs text-neutral-400 dark:text-neutral-500 mt-6">
            © 2024 Caba Business. Tous droits réservés.
          </p>
        </div>
      </div>
    </div>
  );
}