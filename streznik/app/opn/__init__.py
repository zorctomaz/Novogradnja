"""Faza 2: pogoji OPN za parcelo.

Koraki (vse deterministično razen branja odloka):
  1. pis.py        meja parcele, namenska raba, EUP, OPPN in veljavni akt iz PIS/GURS (WFS)
  2. viri.py       besedila odloka (NPB + kasnejše spremembe + tabele EUP), predpomnjena po občini
  3. izvlecek.py   razrez na člene in izbor tistih, ki veljajo za EUP, rabo in objekt
  4. branje.py     Claude prebere izsek in vrne enotno strukturo pogojev s členi kot virom
  5. skladnost.py  primerjava izbranega objekta s pogoji (ok / krši / nejasno)
"""
