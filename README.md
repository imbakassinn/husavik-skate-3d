# Húsavík Skate 3D (Next.js + Vercel + GitHub Fixes)

Þrívíddar hjólabrettaleikur um Húsavík, byggður á `Husavik_adaluppdrattur.blend` með innbyggðu húsavali fyrir lagfæringartillögur og skjáskot.

## Uppsetning á Vercel

1. Settu þessa möppu (`husavik-skate-web`) á GitHub (t.d. `imbakassinn/husavik-skate-3d`).
2. Búðu til **Fine-grained Personal Access Token** á GitHub (`Settings -> Developer settings -> Personal access tokens`) með aðgangi að þessu repo:
   - **Contents:** Read and write *(fyrir skjáskot í `fixes/shots/`)*
   - **Issues:** Read and write *(fyrir lagfæringartillögur með merkinu `building-fix`)*
3. Tengdu repo-ið við **Vercel** og bættu við þessum Environment Variables:
   - `GITHUB_TOKEN` = GitHub token-ið þitt
   - `GITHUB_REPO` = `imbakassinn/husavik-skate-3d`
   - `GITHUB_BRANCH` = `main`
4. Deploy!

## Uppfærsla úr Blender

Hvenær sem þú keyrir `python3 update_skate_game.py` uppfærast `public/assets/husavik.glb` og `public/assets/world_meta.json` sjálfkrafa — þá þarftu bara `git add public/assets && git commit -m "Update Húsavík 3D" && git push` og Vercel uppfærir síðuna sjálfkrafa.
