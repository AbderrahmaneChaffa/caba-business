import { Fragment, type ReactNode } from 'react';

/**
 * Précisions séparées par des points, sans celles qui manquent. Chacune garde son propre sens de
 * lecture : en arabe, un nom latin ne déplace pas les points ni ses voisins.
 */
export function Dotted({ parts }: { parts: ReactNode[] }) {
  return parts.filter(Boolean).map((part, index) => (
    // La liste est fixe : le rang suffit à reconnaître chaque élément
    <Fragment key={index}>
      {index > 0 && ' · '}
      <bdi>{part}</bdi>
    </Fragment>
  ));
}
