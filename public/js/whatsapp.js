/* Builds the "Order now" WhatsApp deep link for a given item + quantity. */
(function () {
  function formatPrice(item) {
    if (item.price === null || item.price === undefined) return 'Price on request';
    return `K${Number(item.price).toFixed(2)}`;
  }

  function orderLink(item, whatsappNumber, quantity) {
    if (!whatsappNumber) return null;

    const qty = Number(quantity) > 0 ? Number(quantity) : 1;

    const lines = [
      `Hi, I'd like to order:`,
      `• Item: ${item.model_name}`,
      `• Quantity: ${qty}`,
      `• Price: ${formatPrice(item)}`,
      '',
      'Is this still available?'
    ];

    const text = encodeURIComponent(lines.join('\n'));
    const digits = whatsappNumber.replace(/[^\d]/g, '');
    return `https://wa.me/${digits}?text=${text}`;
  }

  window.WhatsAppOrder = { orderLink, formatPrice };
})();
