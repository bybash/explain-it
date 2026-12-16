# 096. A browser-authored voice for the interactive page

Browser authoring tools can generate samples locally. The existing AAC
encoder calls FFmpeg on the desktop, and browser AAC encoding support
varies. An embedded PCM track is larger but portable. A media URL from a
server or a separate file would also lose the single offline page.

The interactive page can carry canonical mono 16-bit PCM WAV at 8–48 kHz.
It uses a base64 audio data URL and is limited to 16 MiB of decoded data.
The page checks the fixed header, format and declared lengths before
handing the audio to the browser. The renderer still encodes AAC in MP4
with the previous 4 MiB allowance.

Following a separate animation clock can cause audible seeks if the tab's
rendering is throttled. When WAV playback is enabled and running, media
time drives the diagram.
The existing animation clock is used when sound is off or unavailable.
The reader turns sound on explicitly, and the narrator plays the same
sections as the existing voice control. Sharing the page's source link
still carries the authored script and diagram only.

An embedding editor can restore an interrupted stage preview at rest by
opening `#step=3&at=0.5`. The decimal is the fraction of the named step.
The normal `#step=3` link still opens that step fully drawn. The browser
requires its usual user action to re-enable sound after the page reloads.
