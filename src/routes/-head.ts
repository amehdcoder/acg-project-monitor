// Page header carried over from the original index.html.
export const headMeta: Array<Record<string, string>> = [
  {
    "charSet": "utf-8"
  },
  {
    "name": "viewport",
    "content": "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content"
  },
  {
    "title": "Amehnities — Data Collection & Monitoring Platform"
  },
  {
    "name": "format-detection",
    "content": "telephone=no"
  },
  {
    "name": "msapplication-tap-highlight",
    "content": "no"
  },
  {
    "name": "mobile-web-app-capable",
    "content": "yes"
  },
  {
    "name": "apple-mobile-web-app-capable",
    "content": "yes"
  },
  {
    "name": "apple-mobile-web-app-status-bar-style",
    "content": "black-translucent"
  },
  {
    "name": "description",
    "content": "Amehnities: Professional data collection and monitoring platform for public health and developmental projects. Innovation. Inclusion. Impact."
  },
  {
    "name": "author",
    "content": "Amehnities Consulting Group"
  },
  {
    "name": "theme-color",
    "content": "#1E3A8A"
  },
  {
    "property": "og:title",
    "content": "Amehnities — Data Collection & Monitoring Platform"
  },
  {
    "property": "og:description",
    "content": "Professional data collection and monitoring platform for public health and developmental projects by Amehnities Consulting Group."
  },
  {
    "property": "og:type",
    "content": "website"
  },
  {
    "property": "og:url",
    "content": "https://www.amehnities.org/"
  },
  {
    "property": "og:image",
    "content": "https://www.amehnities.org/og-image.png"
  },
  {
    "name": "twitter:card",
    "content": "summary_large_image"
  },
  {
    "name": "twitter:site",
    "content": "@ACGConsulting"
  },
  {
    "name": "twitter:title",
    "content": "Amehnities — Data Collection & Monitoring Platform"
  },
  {
    "name": "twitter:description",
    "content": "Professional data collection and monitoring platform for public health and developmental projects."
  },
  {
    "name": "twitter:image",
    "content": "https://www.amehnities.org/og-image.png"
  }
];

export const headLinks: Array<Record<string, string>> = [
  {
    "rel": "canonical",
    "href": "https://www.amehnities.org/"
  },
  {
    "rel": "preconnect",
    "href": "https://fonts.googleapis.com"
  },
  {
    "rel": "preconnect",
    "href": "https://fonts.gstatic.com",
    "crossOrigin": "anonymous"
  },
  {
    "href": "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=IBM+Plex+Sans:wght@300;400;500;600;700&display=swap",
    "rel": "stylesheet"
  },
  {
    "rel": "icon",
    "href": "/favicon.ico",
    "sizes": "any"
  },
  {
    "rel": "icon",
    "type": "image/png",
    "sizes": "32x32",
    "href": "/favicon.png"
  },
  {
    "rel": "icon",
    "type": "image/png",
    "sizes": "192x192",
    "href": "/pwa-icon-192.png"
  },
  {
    "rel": "icon",
    "type": "image/png",
    "sizes": "512x512",
    "href": "/pwa-icon-512.png"
  },
  {
    "rel": "apple-touch-icon",
    "href": "/apple-touch-icon.png"
  },
  {
    "rel": "mask-icon",
    "href": "/favicon.png",
    "color": "#1E3A8A"
  },
  {
    "rel": "manifest",
    "href": "/manifest.webmanifest"
  }
];

// The first entry restores font size, colour-vision and accessibility preferences before first paint (ported from main.tsx).
export const headScripts: Array<Record<string, string>> = [
  {
    "children": "try{var d=document.documentElement;var th=localStorage.getItem(\"amehnities-theme\");if(th===\"dark\"){d.classList.add(\"dark\");d.style.colorScheme=\"dark\"}var f=localStorage.getItem(\"app_font_size\");if(f)d.style.fontSize=f===\"small\"?\"14px\":f===\"large\"?\"18px\":f===\"x-large\"?\"20px\":\"16px\";var c=localStorage.getItem(\"app_cvd_mode\");if(c&&c!==\"default\")d.setAttribute(\"data-cvd\",c);var a=JSON.parse(localStorage.getItem(\"a11y_prefs\")||\"{}\");if(a.readingMode)d.setAttribute(\"data-reading-mode\",\"true\");if(a.largeClickTargets)d.setAttribute(\"data-large-targets\",\"true\");if(a.reducedMotion)d.style.setProperty(\"--animation-duration\",\"0s\")}catch(e){}"
  },
  {
    "type": "application/ld+json",
    "children": "{\"@context\": \"https://schema.org\", \"@type\": \"Organization\", \"name\": \"Amehnities Consulting Group\", \"url\": \"https://www.amehnities.org/\", \"logo\": \"https://www.amehnities.org/pwa-icon-512.png\", \"sameAs\": [\"https://twitter.com/ACGConsulting\"]}"
  },
  {
    "type": "application/ld+json",
    "children": "{\"@context\": \"https://schema.org\", \"@type\": \"WebSite\", \"name\": \"Amehnities\", \"url\": \"https://www.amehnities.org/\", \"description\": \"Professional data collection and monitoring platform for public health and developmental projects.\"}"
  }
];
