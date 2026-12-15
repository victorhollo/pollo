// Excalidrawin fontit tulevat Pöllön omalta palvelimelta (public/excalidraw-assets), ei ulkopuolisesta CDN:stä.
// Pitää asettaa ennen kuin Excalidraw ladataan, siksi oma moduuli, joka tuodaan ensimmäisenä.
(window as unknown as { EXCALIDRAW_ASSET_PATH: string }).EXCALIDRAW_ASSET_PATH = new URL(
  import.meta.env.BASE_URL + 'excalidraw-assets/',
  location.href,
).href;
