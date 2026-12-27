import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, CheckCircle, AlertCircle, Mail } from 'lucide-react';
import { Button } from '../../shared/components/Button';
import { useAuth } from '../../services/auth/AuthContext';

export function EmailVerification() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { verifyEmail, isLoading: authLoading } = useAuth();
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'idle'>('idle');
  const [message, setMessage] = useState<string>('');

  useEffect(() => {
    const verify = async () => {
      const id = searchParams.get('id');
      const hash = searchParams.get('hash');
      const signature = searchParams.get('signature');

      if (!id || !hash || !signature) {
        setStatus('error');
        setMessage('Lien de vérification invalide. Paramètres manquants.');
        return;
      }

      setStatus('loading');
      try {
        await verifyEmail({ id, hash, signature });
        setStatus('success');
        setMessage('Votre email a été vérifié avec succès !');
      } catch (err: any) {
        setStatus('error');
        setMessage(err.response?.data?.error?.message || 'Échec de la vérification. Le lien a peut-être expiré.');
      }
    };

    verify();
  }, [searchParams, verifyEmail]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-4">
        <div className="w-full max-w-md text-center">
          <div className="w-16 h-16 mx-auto mb-6 bg-teal-100 dark:bg-teal-900/30 rounded-full flex items-center justify-center">
            <Loader2 className="h-8 w-8 text-teal-600 dark:text-teal-400 animate-spin" />
          </div>
          <h1 className="text-xl font-medium text-neutral-900 dark:text-neutral-50">
            Vérification en cours...
          </h1>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-4">
      <div className="w-full max-w-md text-center">
        {/* Logo */}
        <div className="mb-8">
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
        </div>

        {/* Status */}
        <div className="card">
          <div className="card-content space-y-6">
            {status === 'success' ? (
              <>
                <div className="w-16 h-16 mx-auto bg-profit-100 dark:bg-profit-900/30 rounded-full flex items-center justify-center">
                  <CheckCircle className="h-8 w-8 text-profit-600 dark:text-profit-400" />
                </div>
                <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">
                  Email vérifié !
                </h1>
                <p className="text-neutral-600 dark:text-neutral-400">
                  {message}
                </p>
                <Button variant="primary" onClick={() => navigate('/login')}>
                  Se connecter
                </Button>
              </>
            ) : (
              <>
                <div className="w-16 h-16 mx-auto bg-loss-100 dark:bg-loss-900/30 rounded-full flex items-center justify-center">
                  <AlertCircle className="h-8 w-8 text-loss-600 dark:text-loss-400" />
                </div>
                <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-50">
                  Échec de la vérification
                </h1>
                <p className="text-neutral-600 dark:text-neutral-400">
                  {message}
                </p>
                <div className="space-y-3">
                  <Button variant="primary" onClick={() => navigate('/auth/resend-verification')}>
                    Renvoyer l'email
                  </Button>
                  <Button variant="ghost" onClick={() => navigate('/login')}>
                    Retour à la connexion
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-neutral-400 dark:text-neutral-500 mt-6">
          © 2024 Caba Business. Tous droits réservés.
        </p>
      </div>
    </div>
  );
}