/**
 * The blog's only JavaScript (D-228): it brings the pre-rendered header to life so the Dark mode and High contrast
 * switches and the site menu work, as on the shop. The rest of the page stays plain HTML. The header's data is written into the page.
 * It also shows a recipe card's Print recipe button (BLOG-24).
 */
import { createRoot } from 'react-dom/client';
import { storefrontDataSchema } from '../logic/storefrontContracts';
import { shopThemeSchema } from '../logic/contracts';
import { z } from 'zod';
import { ShopThemeProvider } from '../theme/ShopThemeProvider';
import { BLOG_HEADER_DATA_ID, BLOG_HEADER_ID, BlogHeader, blogMenuSchema } from './BlogHeader';
import { wirePrintRecipe } from './printRecipe';

const headerDataSchema = z.object({
  shop: storefrontDataSchema.shape.shop,
  menu: blogMenuSchema,
  theme: shopThemeSchema,
});

const element = document.getElementById(BLOG_HEADER_ID);
const parsed = headerDataSchema.safeParse(JSON.parse(document.getElementById(BLOG_HEADER_DATA_ID)?.textContent ?? 'null'));
// Without its data the header stays as built: it still shows and links, only the switches stay still.
if (element && parsed.success) {
  const { theme, ...header } = parsed.data;
  createRoot(element).render(
    <ShopThemeProvider shopTheme={theme}>
      <BlogHeader {...header} />
    </ShopThemeProvider>,
  );
}

wirePrintRecipe(document, () => window.print());
