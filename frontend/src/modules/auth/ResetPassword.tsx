import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { useAuth } from '../../services/auth/AuthContext';

const resetPasswordSchema = z.object({
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères'),
  passwordConfirmation: z.string(),
}).refine((data) => data.password === data.passwordConfirmation, {
  message: 'Les mots de passe ne correspondent pas',
  path: ['passwordConfirmation'],
});

type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

export function ResetPassword() {
  const navigate = useNavigate();
  const { token } = useParams<{ token: string }>();
  const { resetPassword, isLoading: authLoading } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
  });

  const password = watch('password', '');

  const onSubmit = async (data: ResetPasswordFormData) => {
    setError(null);
    try {
      if (!token) throw new Error('Token invalide');
      await resetPassword(token, data.password, data.passwordConfirmation);
      setSuccess(true);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Échec de la réinitialisation. Le lien a peut-être expiré.');
    }
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-4">
        <div className="w-full max-w-md text-center">
          <div className="w-16 h-16 mx-auto mb-6 bg-profit-100 dark:bg-profit-900/30 rounded-full flex items-center justify-center">
            <Lock className="h-8 w-8 text-profit-600 dark:text-profit-400" />
          </div>
          <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50 mb-2">
            Mot de passe réinitialisé
          </h1>
          <p className="text-neutral-600 dark:text-neutral-400 mb-6">
            Votre mot de passe a été mis à jour avec succès.
          </p>
          <Button variant="primary" onClick={() => navigate('/login')}>
            Se connecter
          </Button>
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
          <p className="text-neutral-500 dark:text-neutral-400 mt-2">Nouveau mot de passe</p>
        </div>

        {/* Form */}
        <div className="card">
          <div className="card-content space-y-6">
            {error && (
              <div className="bg-loss-50 border border-loss-200 text-loss-700 px-4 py-3 rounded-lg text-sm" role="alert">
                {error}
              </div>
            )}

            {!token && (
              <div className="bg-loss-50 border border-loss-200 text-loss-700 px-4 py-3 rounded-lg text-sm text-center">
                Lien de réinitialisation invalide ou expiré.
              </div>
            )}

            {token && (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                <div className="space-y-2">
                  <label htmlFor="password" className="label">Nouveau mot de passe</label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      {...register('password')}
                      className={`input pl-10 pr-10 ${errors.password ? 'input-error' : ''}`}
                      placeholder="••••••••"
                      disabled={isSubmitting || authLoading}
                    />
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-neutral-400" />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
                      aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="form-field-error">{errors.password.message}</p>
                  )}
                  <p className="form-field-hint">Au moins 8 caractères</p>
                </div>

                <div className="space-y-2">
                  <label htmlFor="passwordConfirmation" className="label">Confirmer le nouveau mot de passe</label>
                  <div className="relative">
                    <input
                      id="passwordConfirmation"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      {...register('passwordConfirmation')}
                      className={`input pl-10 pr-10 ${errors.passwordConfirmation ? 'input-error' : ''}`}
                      placeholder="••••••••"
                      disabled={isSubmitting || authLoading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
                      aria-label={showConfirmPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    >
                      {showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  {errors.passwordConfirmation && (
                    <p className="form-field-error">{errors.passwordConfirmation.message}</p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  loading={isSubmitting || authLoading}
                  size="lg"
                >
                  {isSubmitting ? 'Mise à jour...' : 'Réinitialiser le mot de passe'}
                </Button>
              </form>
            )}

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