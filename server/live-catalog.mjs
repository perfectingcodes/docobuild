// Previously verified DOCO live records. Explicit identities prevent imported
// copies with the same names/SKUs/amounts from silently changing new purchases.
// These are public Stripe object IDs, not credentials. Update intentionally
// after verifying replacement records; never fall back to a same-name product.
export const LIVE_CATALOG = {
  multi: {
    once: ['prod_VRTbzxW81tWVCS', 'price_1UlcyHG2IwfaSIOPq5nFgGkp'],
    sub: ['prod_VWHnLVgTfPHn1c', 'price_1UldP0G2IwfaSIOPClwNJz6B'],
  },
  sport: {
    once: ['prod_VRTaJBRcWSjb8O', 'price_1UlcyJG2IwfaSIOPlPnAoY3c'],
    sub: ['prod_VWHoOUwpJQMPzP', 'price_1UldP1G2IwfaSIOPwkPh5Mcr'],
  },
  calm: {
    once: ['prod_VRTZeS5QC9cZyu', 'price_1UlcyLG2IwfaSIOPH37g5RiQ'],
    sub: ['prod_VWHoeo1XqbDOUv', 'price_1UldP3G2IwfaSIOPn3Ud73Y4'],
  },
  sleep: {
    once: ['prod_VRTVnXE4AWtwMA', 'price_1UlcyMG2IwfaSIOPtFLAKfCN'],
    sub: ['prod_VWHoRGpIaI8pIi', 'price_1UldP4G2IwfaSIOP6EDgPNq1'],
  },
  mix2: {
    once: ['prod_VnDqO9eVjxwjXd', 'price_1UldP6G2IwfaSIOPwNrlWeBt'],
    sub: ['prod_VnDqO9eVjxwjXd', 'price_1UldP7G2IwfaSIOPL3kfoHcp'],
  },
  mix3: {
    once: ['prod_VnDPgyx2QCxw0s', 'price_1UlcySG2IwfaSIOPZBhmwLDk'],
    sub: ['prod_VnDPgyx2QCxw0s', 'price_1UldP8G2IwfaSIOPTIfmYqOS'],
  },
  stack: {
    once: ['prod_VWHrGFwiXaFqy7', 'price_1UlcyTG2IwfaSIOPH7PlfwoT'],
    sub: ['prod_VWHrGFwiXaFqy7', 'price_1UldPAG2IwfaSIOPiitwkbPd'],
  },
  sample: {
    once: ['prod_Vd9W1Ov7iPqS0G', 'price_1UcHxvG2IwfaSIOPDdtVX9Jr'],
  },
};
