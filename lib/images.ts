/** Some products use images bundled with the storefront, stored as "/file.png". */
export const productImage = (src: string) =>
  src.startsWith('/') ? `${(process.env.NEXT_PUBLIC_STORE_URL || 'https://ecommerce-store-development.vercel.app').replace(/\/$/, '')}${src}` : src
