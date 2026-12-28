<?php

namespace App\Market;

use Brick\Math\BigDecimal;

/**
 * Ce que Caba Market retient a la boutique sur une commande : rien, tant qu'aucun modele economique n'est
 * decide. Un bareme s'ecrira ici, et seulement ici. Le montant est fige dans la commande au moment ou elle
 * est passee : changer le bareme ne touche pas les precedentes.
 *
 * Il ne s'ajoute jamais au total de l'acheteur, et aucune reponse publique ne le montre.
 */
final class PlatformFee
{
    public static function on(Basket $basket): BigDecimal
    {
        return BigDecimal::zero()->toScale($basket->subtotal->getScale());
    }
}
