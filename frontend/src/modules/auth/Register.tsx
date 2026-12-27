import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { useAuth } from '../../services/auth/AuthContext';

const registerSchema = z.object({
  firstName: z.string().min(2, 'Le prénom doit contenir au moins 2 caractères'),
  lastName: z.string().min(2, 'Le nom doit contenir au moins 2 caractères'),
  email: z.string().email('Email invalide'),
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères'),
  passwordConfirmation: z.string(),
  locale: z.enum(['fr', 'ar', 'en']).optional(),
  timezone: z.string().optional(),
  terms: z.boolean().refine((val) => val === true, 'Vous devez accepter les conditions'),
}).refine((data) => data.password === data.passwordConfirmation, {
  message: 'Les mots de passe ne correspondent pas',
  path: ['passwordConfirmation'],
});

type RegisterFormData = z.infer<typeof registerSchema>;

const locales = [
  { value: 'fr', label: 'Français' },
  { value: 'ar', label: 'العربية' },
  { value: 'en', label: 'English' },
];

const timezones = [
  'Africa/Algiers',
  'Europe/Paris',
  'UTC',
  'America/New_York',
  'Asia/Dubai',
];

export function Register() {
  const navigate = useNavigate();
  const { register: registerUser, isLoading: authLoading } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      locale: 'fr',
      timezone: 'Africa/Algiers',
    },
  });

  const password = watch('password', '');

  const onSubmit = async (data: RegisterFormData) => {
    setError(null);
    try {
      await registerUser({
        first_name: data.firstName,
        last_name: data.lastName,
        email: data.email,
        password: data.password,
        password_confirmation: data.passwordConfirmation,
        locale: data.locale,
        timezone: data.timezone,
      });
      navigate('/workspace/select', { replace: true });
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Échec de l\'inscription. Veuillez réessayer.');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-4 py-12">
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
          <p className="text-neutral-500 dark:text-neutral-400 mt-2">Créez votre compte</p>
        </div>

        {/* Register Form */}
        <div className="card">
          <div className="card-content space-y-6">
            {error && (
              <div className="bg-loss-50 border border-loss-200 text-loss-700 px-4 py-3 rounded-lg text-sm" role="alert">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="firstName" className="label">Prénom</label>
                  <input
                    id="firstName"
                    type="text"
                    autoComplete="given-name"
                    {...register('firstName')}
                    className={`input ${errors.firstName ? 'input-error' : ''}`}
                    placeholder="Jean"
                    disabled={isSubmitting || authLoading}
                  />
                  {errors.firstName && (
                    <p className="form-field-error">{errors.firstName.message}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <label htmlFor="lastName" className="label">Nom</label>
                  <input
                    id="lastName"
                    type="text"
                    autoComplete="family-name"
                    {...register('lastName')}
                    className={`input ${errors.lastName ? 'input-error' : ''}`}
                    placeholder="Dupont"
                    disabled={isSubmitting || authLoading}
                  />
                  {errors.lastName && (
                    <p className="form-field-error">{errors.lastName.message}</p>
                  )}
                </div>
              </div>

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
                  <svg className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>
                {errors.email && (
                  <p className="form-field-error">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="password" className="label">Mot de passe</label>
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
                  <svg className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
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
                <p className="form-field-hint">
                  Au moins 8 caractères
                </p>
              </div>

              <div className="space-y-2">
                <label htmlFor="passwordConfirmation" className="label">Confirmer le mot de passe</label>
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

              <div className="space-y-2">
                <label htmlFor="locale" className="label">Langue</label>
                <select
                  id="locale"
                  {...register('locale')}
                  className="input"
                  disabled={isSubmitting || authLoading}
                >
                  {locales.map((l) => (
                    <option key={l.value} value={l.value}>{l.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label htmlFor="timezone" className="label">Fuseau horaire</label>
                <select
                  id="timezone"
                  {...register('timezone')}
                  className="input"
                  disabled={isSubmitting || authLoading}
                >
                  {timezones.map((tz) => (
                    <option key={tz} value={tz}>{tz}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-start gap-3">
                  <input
                    id="terms"
                    type="checkbox"
                    required
                    {...register('terms')}
                    className="mt-1 h-4 w-4 rounded border-neutral-300 text-teal-600 focus:ring-teal-500"
                  />
                  <label htmlFor="terms" className="text-sm text-neutral-600 dark:text-neutral-400">
                    J'accepte les <Link to="/terms" className="text-teal-600 hover:text-teal-500">Conditions d'utilisation</Link> et la <Link to="/privacy" className="text-teal-600 hover:text-teal-500">Politique de confidentialité</Link>
                  </label>
                </div>
                {errors.terms && (
                  <p className="form-field-error">{errors.terms.message}</p>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                fullWidth
                loading={isSubmitting || authLoading}
                size="lg"
              >
                {isSubmitting ? 'Création du compte...' : 'Créer mon compte'}
              </Button>
            </form>
          </div>
        </div>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-neutral-200 dark:border-neutral-700" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-2 bg-white dark:bg-neutral-900 text-neutral-500 dark:text-neutral-400">Déjà un compte ?</span>
          </div>
        </div>

        <div className="text-center">
          <Link to="/login" className="font-medium text-teal-600 hover:text-teal-500 dark:text-teal-400">
            Se connecter
          </Link>
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-neutral-400 dark:text-neutral-500 mt-6">
          © 2024 Caba Business. Tous droits réservés.
        </p>
      </div>
    </div>
  );
}