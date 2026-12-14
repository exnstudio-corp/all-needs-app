/* Signature icons for stock. Every model gets an icon from its category
   (the item type), with the model name used when the type is unknown.
   Used wherever an item has no photo. */
(function () {
  const BY_TYPE = {
    phone: 'fa-mobile-screen-button',
    lcd: 'fa-mobile-screen',
    'big screens': 'fa-mobile-screen',
    'middle screens': 'fa-mobile-screen',
    'small screens': 'fa-mobile-screen',
    'c/c': 'fa-plug',
    'smartphone batteries': 'fa-battery-three-quarters',
    screen: 'fa-mobile-retro',
    'screen protector': 'fa-shield-halved',
    pouch: 'fa-bag-shopping',
    'back cover': 'fa-square',
    housing: 'fa-cube',
    battery: 'fa-battery-three-quarters',
    cable: 'fa-plug',
    charger: 'fa-bolt',
    headset: 'fa-headphones',
    speaker: 'fa-volume-high',
    memory: 'fa-sd-card',
    glue: 'fa-flask',
    engine: 'fa-gear',
    sub: 'fa-volume-low'
  };
  const FALLBACK = 'fa-box';

  function iconFor(item) {
    const type = String((item && item.type) || '').trim().toLowerCase();
    if (BY_TYPE[type]) return BY_TYPE[type];
    const name = String((item && item.model_name) || '').toLowerCase();
    if (/screen protector/.test(name)) return BY_TYPE['screen protector'];
    if (/pouch/.test(name)) return BY_TYPE.pouch;
    if (/battery/.test(name)) return BY_TYPE.battery;
    if (/headset/.test(name)) return BY_TYPE.headset;
    if (/speaker/.test(name)) return BY_TYPE.speaker;
    if (/cable|charger/.test(name)) return BY_TYPE.cable;
    if (/memory|t-flash/.test(name)) return BY_TYPE.memory;
    return FALLBACK;
  }

  window.StockIcons = { iconFor };
})();
