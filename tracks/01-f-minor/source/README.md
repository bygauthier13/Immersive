# Morceau 01 — Fa mineur

Dépose ici les 17 bounces de Logic Pro, sans sous-dossier.

> ⚠️ Le dépôt GitHub est **public**. Passe-le en privé **avant** d'y mettre
> le morceau : Settings → General → Danger Zone → Change visibility → Private.

## Les 17 fichiers

| Fichier | Contenu |
|---|---|
| `q01.wav` … `q15.wav` | La section de chaque question (8 mesures) |
| `t-q04-q05.wav` | La transition marron entre la question 4 et la 5 (4 mesures) |
| `t-q07-q08.wav` | La transition marron entre la question 7 et la 8 (4 mesures) |

Si une transition est ailleurs, garde ce format de nom : `t-qAA-qBB.wav`.

## Réglages du bounce (Fichier → Bounce → Projet ou section)

- Locators **exactement** sur la première et la dernière mesure de la section.
- **Include Audio Tail : activé.** La queue de réverbe et de delay sert à boucler
  sans coupure. Elle ne doit contenir que la résonance, pas le premier temps
  de la section suivante (je le vérifie à la réception).
- **Normalize : Off.** Sinon les sections n'ont plus le même volume entre elles.
- WAV, 24 bits, fréquence du projet, stéréo, sans dither.
- Chaîne master active, comme dans le morceau final.

## À me donner avec les fichiers

- Le **tempo** exact (BPM).
- Le nombre de mesures par section, si ce n'est pas 8 (questions) et 4 (transitions).

## Envoi depuis le navigateur

Sur GitHub, ouvre la branche `claude/great-babbage-0svvu0`, puis ce dossier,
puis **Add file → Upload files**. Glisse les 17 WAV et valide le commit
directement sur la branche. Limite : 25 Mo par fichier (une section de
8 mesures en 24 bits fait environ 5 Mo).
