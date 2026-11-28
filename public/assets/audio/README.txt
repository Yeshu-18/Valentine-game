Place your custom audio/video tracks in this folder (`public/assets/audio/`):

1. Grand Piano ("En Kadhale"):
   - /public/assets/audio/en-kadhale.mp4  (or en-kadhale.mp3)

2. Acoustic Guitar ("Thuli Thuli"):
   - /public/assets/audio/thuli-thuli.mp4 (or thuli-thuli.mp3)

When present, interacting with the Grand Piano or Acoustic Guitar in the Floor 1 Music Lounge (pressing E or Space) will automatically play these tracks alongside the animated keys, strings, and on-screen melody guide. If a file is not present yet, the game gracefully falls back to synthesized Web Audio notes.

Bonus — Custom Songs & Voice Notes (Chapter II & Chapter III)

Folder: /public/assets/audio/

File Path	                                                In-Game Usage	                                                           Current Fallback if Empty
/public/assets/audio/proposal-song.mp3	                     Plays softly when the kneeling mist figure appears on the Proposal Stage	/public/assets/audio/en-kadhale.mp3
/public/assets/audio/wedding-song.mp3	                     Plays when the fireworks, 360° Memory Sky, and marriage ceremony begin	   /public/assets/audio/thuli-thuli.mp3
/public/assets/audio/voice/proposal-1.mp3 … proposal-6.mp3	Optional recorded voice notes for each of the 6 proposal message lines	  Romantic harp/pad chords