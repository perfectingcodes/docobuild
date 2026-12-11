// Previously verified DOCO live records. Explicit identities prevent imported
// copies with the same names/SKUs/amounts from silently changing new purchases.
// These are public Stripe object IDs, not credentials. Update intentionally
// after verifying replacement records; never fall back to a same-name product.
export const LIVE_CATALOG = {
  multi: {
    once: ['prod_VRTbzxW81tWVCS', 'price_1UlcyHG2IwfaSIOPq5nFgGkp'],
    sub: ['prod_VWHnLVgTfPHn1c', 'price_1UVFDxG2IwfaSIOPGboDTe9K'],
  },
  sport: {
    once: ['prod_VRTaJBRcWSjb8O', 'price_1UlcyJG2IwfaSIOPlPnAoY3c'],
    sub: ['prod_VWHoOUwpJQMPzP', 'price_1UVFEOG2IwfaSIOPIx8Ycp19'],
  },
  calm: {
    once: ['prod_VRTZeS5QC9cZyu', 'price_1UlcyLG2IwfaSIOPH37g5RiQ'],
    sub: ['prod_VWHoeo1XqbDOUv', 'price_1UVFEmG2IwfaSIOPATuVpzcH'],
  },
  sleep: {
    once: ['prod_VRTVnXE4AWtwMA', 'price_1UlcyMG2IwfaSIOPtFLAKfCN'],
    sub: ['prod_VWHoRGpIaI8pIi', 'price_1UVFF3G2IwfaSIOP56O6lkkj'],
  },
  'duo-domore': {
    once: ['prod_VWHptSy4JBV0OE', 'price_1UlcyOG2IwfaSIOPQ86GnICv'],
    sub: ['prod_VWHpiZzjz8YGGQ', 'price_1UVFGHG2IwfaSIOPKOJ3sdiZ'],
  },
  'duo-relax': {
    once: ['prod_VWHqRuzzK9AsG2', 'price_1UlcyQG2IwfaSIOPQny4OZcs'],
    sub: ['prod_VWHrUYWq9G1MBP', 'price_1UVFHXG2IwfaSIOPIyDVkqBU'],
  },
  mix3: {
    once: ['prod_VnDPgyx2QCxw0s', 'price_1UlcySG2IwfaSIOPZBhmwLDk'],
  },
  stack: {
    once: ['prod_VWHrGFwiXaFqy7', 'price_1UlcyTG2IwfaSIOPH7PlfwoT'],
  },
  sample: {
    once: ['prod_Vd9W1Ov7iPqS0G', 'price_1UcHxvG2IwfaSIOPDdtVX9Jr'],
  },
};
