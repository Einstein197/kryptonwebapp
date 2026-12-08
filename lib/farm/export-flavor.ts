// Pure flavor content for the Export Contracts order card - same spirit
// as lib/town/news.ts's NewsTicker headlines, just templated with the
// current order's country/crop so it reads as "about this delivery."
// No gameplay logic reads this.

const TEMPLATES: string[] = [
  "{country} officials insist their {crop} shortage is 'purely coincidental' and definitely not because Kryptonville undercut them again.",
  "Rumor has it {country} chefs have declared Kryptonville {crop} 'suspiciously good for a town run by scarecrows.'",
  "{country}'s trade ministry requests {crop}, citing 'reasons' and a suspiciously large appetite.",
  "Dockworkers in {country} prepare for the Kryptonville {crop} shipment, muttering about 'last time's quality control.'",
  "{country} diplomats negotiate for Kryptonville {crop}, insisting the deal is 'strictly business, not a bet.'",
  "Word from {country}: their {crop} reserves are 'embarrassingly low.' Kryptonville smells opportunity.",
  "{country}'s royal {crop} taster reportedly wept with joy over last month's Kryptonville shipment.",
  "Economists in {country} can't explain why Kryptonville {crop} keeps outperforming local supply, blame 'good soil and better vibes.'",
  "{country} customs officials brace for the usual flood of paperwork over a few crates of {crop}.",
  "A {country} food critic once called Kryptonville {crop} 'unreasonably good for something grown by amateurs.'",
  "Kryptonville's trade office confirms {country} really, really wants this {crop} shipment on time.",
  "{country} markets report {crop} prices wobbling nervously ahead of the Kryptonville shipment.",
  "Local legend says a single crate of Kryptonville {crop} once calmed an entire {country} trade dispute.",
  "{country}'s ambassador personally requested extra {crop}, 'for research purposes.'",
  "Kryptonville dockworkers load the {country}-bound {crop} shipment, humming the trade anthem nobody wrote.",
  "{country} grocers reportedly pre-order Kryptonville {crop} 'before the good stuff runs out.'",
];

export function exportOrderFlavorText(orderId: number, countryName: string, cropName: string): string {
  const template = TEMPLATES[((orderId % TEMPLATES.length) + TEMPLATES.length) % TEMPLATES.length];
  return template.replaceAll("{country}", countryName).replaceAll("{crop}", cropName);
}
