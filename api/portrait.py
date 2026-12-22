"""Le portrait d'une plante : une photo detouree sur iPhone, mise en scene ici.

L'iPhone fait le plus dur — « Copier le sujet » ou « Partager » une photo
dont on a souleve la plante donne un PNG a fond transparent. Le serveur ne
detoure donc rien : il recadre, met a l'echelle, accorde les couleurs a la
palette de l'app (vert nuit, sauge, creme) et pose une ombre douce, pour que
dix photos prises sous dix lumieres differentes forment une grille.

Fonction pure (octets -> octets) : testable sans base ni serveur.
"""

from __future__ import annotations

import io

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

# Le plus grand cote du sujet, avant la marge. Les cartes font ~180 px de
# large, la fiche ~400 : 900 couvre l'ecran Retina sans alourdir la grille.
TAILLE_SUJET = 900
# Les derives servis a l'ecran. Le PNG reste le maitre (il garde l'ombre sans
# perte), mais 650 Ko decodes a 900 px pour une case de 163 px : neuf fois de
# suite, c'est CE qui faisait ramer la grille sur l'iPhone.
TAILLE_VIGNETTE = 480  # 163 px de large, ecran 3x
QUALITE_GRANDE = 82
QUALITE_VIGNETTE = 78
QUALITE_ALPHA = 90

# Couleur de l'ombre : le `--nuit` de styles.css, pas du noir. Une ombre
# noire sur fond vert sombre se lit comme un trou ; teintee, comme un sol.
OMBRE_RVB = (8, 26, 16)

# Etalonnage, volontairement leger : on accorde, on ne filtre pas.
SATURATION = 0.90
CONTRASTE = 1.04
LUMINOSITE = 1.03
# Teinte tiree vers la sauge (#A9D6A0) a 6 % dans les tons moyens.
TEINTE = (169, 214, 160)
MELANGE_TEINTE = 0.06


class PortraitInvalide(ValueError):
    """La photo ne porte pas de transparence : elle n'a pas ete detouree."""


def _sujet(img: Image.Image) -> Image.Image:
    """Recadre au plus pres du sujet (alpha > 8 : on ignore le halo du detourage)."""
    alpha = img.getchannel("A")
    boite = alpha.point(lambda a: 255 if a > 8 else 0).getbbox()
    if boite is None:
        raise PortraitInvalide("image entierement transparente")
    return img.crop(boite)


def _etalonner(img: Image.Image) -> Image.Image:
    alpha = img.getchannel("A")
    rvb = img.convert("RGB")
    rvb = ImageEnhance.Color(rvb).enhance(SATURATION)
    rvb = ImageEnhance.Contrast(rvb).enhance(CONTRASTE)
    rvb = ImageEnhance.Brightness(rvb).enhance(LUMINOSITE)
    # Melange en lumiere douce : la teinte touche les tons moyens, laisse les
    # blancs et les noirs tranquilles — un voile, pas un filtre Instagram.
    teinte = Image.new("RGB", rvb.size, TEINTE)
    rvb = Image.blend(rvb, ImageChops.soft_light(rvb, teinte), MELANGE_TEINTE * 4)
    rvb.putalpha(alpha)
    return rvb


def _ombre(sujet: Image.Image, marge: int) -> Image.Image:
    """Toile transparente avec deux ombres sous le sujet.

    - une ombre portee : la silhouette elle-meme, floutee, decalee vers le bas ;
    - une ombre de contact : une ellipse ecrasee au pied du pot, plus dense.
    Sans la seconde, la plante flotte ; sans la premiere, elle est collee.
    """
    larg, h = sujet.size
    toile = Image.new("RGBA", (larg + 2 * marge, h + 2 * marge), (0, 0, 0, 0))

    silhouette = sujet.getchannel("A").point(lambda a: int(a * 0.45))
    portee = Image.new("L", toile.size, 0)
    portee.paste(silhouette, (marge, marge + int(h * 0.025)))
    portee = portee.filter(ImageFilter.GaussianBlur(marge * 0.45))

    contact = Image.new("L", toile.size, 0)
    largeur = int(larg * 0.62)
    cx, base = toile.width // 2, marge + h
    ImageDraw.Draw(contact).ellipse(
        (cx - largeur // 2, base - marge * 0.18, cx + largeur // 2, base + marge * 0.22),
        fill=150,
    )
    contact = contact.filter(ImageFilter.GaussianBlur(marge * 0.22))

    alpha = ImageChops.lighter(portee, contact)
    ombre = Image.new("RGBA", toile.size, (*OMBRE_RVB, 0))
    ombre.putalpha(alpha)
    toile.alpha_composite(ombre)
    return toile


def traiter(contenu: bytes) -> bytes:
    """PNG detoure en entree, PNG mis en scene en sortie."""
    img = Image.open(io.BytesIO(contenu))
    img = ImageOps.exif_transpose(img)
    if img.mode not in ("RGBA", "LA", "PA") and "transparency" not in img.info:
        raise PortraitInvalide(
            "pas de transparence : detoure la plante sur l'iPhone "
            "(appui long sur le sujet, puis Partager) avant de l'envoyer")
    img = img.convert("RGBA")
    # Un PNG peut avoir un canal alpha entierement opaque (capture d'ecran,
    # export d'appli) : pas de sujet a isoler, ce serait un rectangle ombre.
    if img.getchannel("A").getextrema()[0] > 200:
        raise PortraitInvalide("aucune zone transparente : la photo n'est pas detouree")

    sujet = _sujet(img)
    sujet.thumbnail((TAILLE_SUJET, TAILLE_SUJET), Image.LANCZOS)
    sujet = _etalonner(sujet)

    marge = max(24, int(max(sujet.size) * 0.08))
    toile = _ombre(sujet, marge)
    toile.alpha_composite(sujet, (marge, marge))

    sortie = io.BytesIO()
    toile.save(sortie, "PNG", optimize=True)
    return sortie.getvalue()


def _webp(img: Image.Image, qualite: int) -> bytes:
    sortie = io.BytesIO()
    img.save(sortie, "WEBP", quality=qualite, alpha_quality=QUALITE_ALPHA, method=4)
    return sortie.getvalue()


def derives(rendu: bytes) -> dict[str, bytes]:
    """PNG mis en scene -> {suffixe: WebP} : la fiche et la carte de la grille."""
    img = Image.open(io.BytesIO(rendu)).convert("RGBA")
    vignette = img.copy()
    vignette.thumbnail((TAILLE_VIGNETTE, TAILLE_VIGNETTE), Image.LANCZOS)
    return {
        "webp": _webp(img, QUALITE_GRANDE),
        "carte.webp": _webp(vignette, QUALITE_VIGNETTE),
    }
