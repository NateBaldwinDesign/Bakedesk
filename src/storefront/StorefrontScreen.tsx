import { useEffect } from 'react';
import { APP_NAME, SHOP_ID } from '../config';
import { NotSetUp } from '../components/NotSetUp';
import { StandalonePage } from '../components/StandalonePage';
import { Band, Storefront, StorefrontFooter } from './Storefront';

const GOOGLE_TAG_ID = 'GTM-WMMJW5J6';
const GOOGLE_TAG_SRC = `https://www.googletagmanager.com/gtm.js?id=${GOOGLE_TAG_ID}`;
const GOOGLE_TAG_INIT_ID = 'bd-google-tag-init';

/**
 * Loads Google Tag only while the storefront home route is mounted.
 */
function useStorefrontGoogleTag() {
  useEffect(() => {
    const sourceSelector = `script[src="${GOOGLE_TAG_SRC}"]`;
    const initSelector = `script#${GOOGLE_TAG_INIT_ID}`;
    const existingSource = document.head.querySelector<HTMLScriptElement>(sourceSelector);
    const existingInit = document.head.querySelector<HTMLScriptElement>(initSelector);
    const sourceScript = existingSource ?? document.createElement('script');
    const initScript = existingInit ?? document.createElement('script');
    const addedSource = !existingSource;
    const addedInit = !existingInit;

    if (addedSource) {
      sourceScript.async = true;
      sourceScript.src = GOOGLE_TAG_SRC;
      document.head.appendChild(sourceScript);
    }

    if (addedInit) {
      initScript.id = GOOGLE_TAG_INIT_ID;
      initScript.text = `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
`;
      document.head.appendChild(initScript);
    }

    return () => {
      if (addedSource) sourceScript.remove();
      if (addedInit) initScript.remove();
    };
  }, []);
}

/** The customer storefront, the site's home page (plan Section 10.1). */
export function StorefrontScreen() {
  useStorefrontGoogleTag();

  return (
    <StandalonePage wide>
      {SHOP_ID ? (
        <Storefront shopId={SHOP_ID} fallbackName={APP_NAME} />
      ) : (
        <>
          <Band>
            <NotSetUp audience="customer" />
          </Band>
          <StorefrontFooter name={APP_NAME} band />
        </>
      )}
    </StandalonePage>
  );
}
