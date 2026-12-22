type WebMetadata = {
  title: string;
  description: string;
  keywords?: string;
  canonicalPath?: string;
  ogTitle?: string;
  ogDescription?: string;
  imagePath?: string;
};

const ensureMetaTag = (selector: string, attributes: Record<string, string>) => {
  if (typeof document === 'undefined') {
    return null;
  }

  let element = document.head.querySelector(selector) as HTMLMetaElement | null;

  if (!element) {
    element = document.createElement('meta');
    Object.entries(attributes).forEach(([key, value]) => element?.setAttribute(key, value));
    document.head.appendChild(element);
  }

  return element;
};

const ensureLinkTag = (selector: string, attributes: Record<string, string>) => {
  if (typeof document === 'undefined') {
    return null;
  }

  let element = document.head.querySelector(selector) as HTMLLinkElement | null;

  if (!element) {
    element = document.createElement('link');
    Object.entries(attributes).forEach(([key, value]) => element?.setAttribute(key, value));
    document.head.appendChild(element);
  }

  return element;
};

export const applyWebMetadata = ({
  title,
  description,
  keywords,
  canonicalPath = '/',
  ogTitle,
  ogDescription,
  imagePath = '/social-preview.png',
}: WebMetadata) => {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }

  const canonicalUrl = new URL(canonicalPath, window.location.origin).toString();
  const imageUrl = new URL(imagePath, window.location.origin).toString();

  document.title = title;
  document.documentElement.lang = 'en';
  document.documentElement.style.scrollBehavior = 'smooth';

  const descriptionTag = ensureMetaTag('meta[name="description"]', { name: 'description' });
  if (descriptionTag) {
    descriptionTag.content = description;
  }

  const keywordsTag = ensureMetaTag('meta[name="keywords"]', { name: 'keywords' });
  if (keywordsTag) {
    keywordsTag.content = keywords ?? '';
  }

  const robotsTag = ensureMetaTag('meta[name="robots"]', { name: 'robots' });
  if (robotsTag) {
    robotsTag.content = 'index, follow, max-image-preview:large';
  }

  const ogTitleTag = ensureMetaTag('meta[property="og:title"]', { property: 'og:title' });
  if (ogTitleTag) {
    ogTitleTag.content = ogTitle ?? title;
  }

  const ogDescriptionTag = ensureMetaTag('meta[property="og:description"]', {
    property: 'og:description',
  });
  if (ogDescriptionTag) {
    ogDescriptionTag.content = ogDescription ?? description;
  }

  const ogTypeTag = ensureMetaTag('meta[property="og:type"]', { property: 'og:type' });
  if (ogTypeTag) {
    ogTypeTag.content = 'website';
  }

  const ogUrlTag = ensureMetaTag('meta[property="og:url"]', { property: 'og:url' });
  if (ogUrlTag) {
    ogUrlTag.content = canonicalUrl;
  }

  const ogImageTag = ensureMetaTag('meta[property="og:image"]', { property: 'og:image' });
  if (ogImageTag) {
    ogImageTag.content = imageUrl;
  }

  const twitterCardTag = ensureMetaTag('meta[name="twitter:card"]', {
    name: 'twitter:card',
  });
  if (twitterCardTag) {
    twitterCardTag.content = 'summary_large_image';
  }

  const twitterTitleTag = ensureMetaTag('meta[name="twitter:title"]', {
    name: 'twitter:title',
  });
  if (twitterTitleTag) {
    twitterTitleTag.content = ogTitle ?? title;
  }

  const twitterDescriptionTag = ensureMetaTag('meta[name="twitter:description"]', {
    name: 'twitter:description',
  });
  if (twitterDescriptionTag) {
    twitterDescriptionTag.content = ogDescription ?? description;
  }

  const twitterImageTag = ensureMetaTag('meta[name="twitter:image"]', {
    name: 'twitter:image',
  });
  if (twitterImageTag) {
    twitterImageTag.content = imageUrl;
  }

  const canonicalTag = ensureLinkTag('link[rel="canonical"]', { rel: 'canonical' });
  if (canonicalTag) {
    canonicalTag.href = canonicalUrl;
  }
};
