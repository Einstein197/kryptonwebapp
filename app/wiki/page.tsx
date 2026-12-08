import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Krypton Farm Wiki",
  description: "Every number behind Krypton's farming game: crops, animals, crafting, leveling, water, and coins.",
};

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full min-w-[420px] border-collapse text-xs tabular-nums">
        <thead>
          <tr className="text-ink-soft">
            {head.map((h, i) => (
              <th key={h} className={`border-b border-black/10 px-2 py-1.5 font-semibold ${i > 0 ? "text-right" : "text-left"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} className="border-b border-black/5">
              {row.map((cell, ci) => (
                <td key={ci} className={`px-2 py-1.5 ${ci > 0 ? "text-right" : ""}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-16 space-y-3">
      <h2 className="text-base font-bold">{title}</h2>
      {intro ? <p className="text-sm text-ink-soft">{intro}</p> : null}
      {children}
    </section>
  );
}

const NAV = [
  { id: "overview", label: "Overview" },
  { id: "crops", label: "Crops" },
  { id: "animals", label: "Barn" },
  { id: "orchard", label: "Orchard" },
  { id: "feedmill", label: "Feed Mill" },
  { id: "craft", label: "Craft" },
  { id: "well", label: "Well" },
  { id: "silo", label: "Silo" },
  { id: "leveling", label: "Leveling" },
  { id: "coins", label: "Coins" },
  { id: "challenges", label: "Challenges" },
  { id: "market", label: "Market" },
  { id: "battlepass", label: "Battle Pass" },
  { id: "export", label: "Export" },
  { id: "pvp", label: "PVP" },
  { id: "themes", label: "Themes" },
  { id: "tips", label: "Tips" },
];

export default function WikiPage() {
  return (
    <div className="mx-auto max-w-md pb-16">
      <div className="sticky top-0 z-10 bg-brand-green text-white shadow-sm">
        <div className="flex items-center gap-3 px-5 py-3">
          <Link href="/profile" className="text-xs font-semibold text-white/80">
            ← Back
          </Link>
          <h1 className="text-sm font-bold">🌾 Krypton Farm Wiki</h1>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-white/15 bg-card/95 px-3 py-2 backdrop-blur">
          {NAV.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold text-ink-soft hover:bg-brand-green-soft hover:text-brand-green-dark"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </div>

      <div className="space-y-6 p-5">
        <p className="text-xs text-ink-soft">
          Every number behind the game: crops, animals, crafting, leveling, water, and coins.
        </p>
        <Section id="overview" title="🧑‍🌾 Overview" intro="You run a small farm: grow crops, raise animals, and turn both into coins and experience.">
          <Card className="space-y-2 text-sm">
            <p className="font-semibold">🌱 Plant → 💧 Water → 🌾 Harvest → 🧺 Sell (Silo)</p>
            <p className="font-semibold">🐔 Feed animal → 🥚 Collect → 🍳 Craft → 💰 Sell crafted</p>
            <p className="text-xs text-ink-soft">
              Both loops pay coins <i>and</i> xp. Coins buy upgrades; xp raises your farm level, which unlocks new crops
              and animals.
            </p>
          </Card>
        </Section>

        <Section id="crops" title="🌾 Crops & Growing" intro="Plant a seed, water it once, wait for it to grow, then harvest.">
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">Watering and death</h3>
            <p className="text-xs text-ink-soft">
              Each tile needs exactly 1 water, used any time between planting and harvest. If a tile finishes growing
              and was never watered, it wilts (💀 dead) instead of becoming ready. A dead tile can be cleared for free
              (crop lost, no refund) or revived for 5 ⭐ (or by watching an ad, keeps the crop, restarts growth from
              zero). A still-growing tile can also be finished instantly for 8 ⭐ (or by watching an ad) instead of
              waiting, or cancelled early for a 50% coin refund if you planted the wrong thing or won&apos;t have
              water in time.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">🧺 Harvest All / 🌱 Plant All / 💧 Water All</h3>
            <p className="text-xs text-ink-soft">
              Once your grid is bigger than 3×3, three bulk buttons appear above the grid. <b>Harvest All</b>
              collects every tile that&apos;s ready in one tap. <b>Plant All</b> lets you pick one crop and a
              quantity (leave it blank to fill every empty tile) and plants that many, watering each one too as
              long as you have enough coins and water - if you run short of either, it plants/waters as many as it
              can afford instead of failing outright. <b>Water All</b> waters every still-growing, unwatered tile
              up to however much water you have - handy right after buying more water if Plant All left some tiles
              dry. A fourth button below them lets you watch an ad to instantly finish every currently-growing tile
              at once, up to 5 times a day.
            </p>
          </Card>
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">Harvest quality</h3>
            <Table
              head={["Quality", "Chance", "Sell ×", "XP ×"]}
              rows={[
                ["Normal", "60%", "1.0×", "1.0×"],
                ["Good", "25%", "1.1×", "1.2×"],
                ["Excellent", "12%", "1.25×", "1.5×"],
                ["✨ Golden", "3%", "1.5×", "2.5×"],
              ]}
            />
          </Card>
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">Crop catalog</h3>
            <Table
              head={["Crop", "Cost", "Sell", "Grow", "XP", "Lv."]}
              rows={[
                ["🌾 Wheat", 5, 8, "30s", 5, 1],
                ["🥕 Carrot", 8, 13, "1min", 8, 1],
                ["🥔 Potato", 12, 20, "1.5min", 12, 2],
                ["🌽 Corn", 18, 30, "2min", 16, 3],
                ["🍅 Tomato", 25, 42, "3min", 22, 4],
                ["🧅 Onion", 35, 58, "4min", 28, 5],
                ["🥬 Lettuce", 45, 75, "5min", 35, 6],
                ["🥦 Cabbage", 60, 100, "6min", 42, 8],
                ["🎃 Pumpkin", 80, 135, "7min", 50, 10],
                ["🍓 Strawberry", 100, 170, "8min", 58, 12],
                ["🍉 Watermelon", 130, 220, "9min", 68, 14],
                ["🍇 Grape", 165, 280, "10min", 78, 17],
                ["🌻 Sunflower", 200, 340, "12min", 90, 20],
                ["🫐 Blueberry", 250, 425, "14min", 105, 23],
                ["☕ Coffee", 310, 530, "16min", 120, 27],
                ["🌶️ Pepper", 380, 650, "17.5min", 140, 31],
              ]}
            />
            <p className="text-xs text-ink-soft">
              Sell/XP are base values at Normal quality. Your grid starts at 3×3 and can be expanded up to 12×12.
            </p>
          </Card>
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">⚠️ Gamble crops</h3>
            <Table
              head={["Crop", "Cost", "Grow", "Wither %", "Jackpot coins", "Jackpot XP", "Lv."]}
              rows={[
                ["👻 Ghost Pepper", 500, "8min", "40%", "1,400", 180, 15],
                ["🔥 Inferno Melon", 2500, "15min", "45%", "7,700", 320, 28],
              ]}
            />
            <p className="text-xs text-ink-soft">
              Marked ⚠️ in the planting picker. These skip the normal quality roll and the Silo entirely: on harvest
              you either lose the crop outright (no coins, no xp) at the wither chance shown, or get the full jackpot
              credited straight to your coins and xp. They&apos;re excluded from Plant All - harvest them one at a
              time, on purpose.
            </p>
          </Card>
        </Section>

        <Section id="animals" title="🐔 Animals & Barn" intro="Buy an animal into one of your 6 Barn slots, feed it, then collect once ready.">
          <Card className="space-y-2 text-sm">
            <p className="text-xs text-ink-soft">
              <strong>Feed</strong> → busy for its cooldown → <strong>Collect</strong>, choosing <i>Sell</i> (instant
              coins + xp) or <i>Keep</i> (stores the product for Premium Feed or Craft, still grants xp). You can also{" "}
              <strong>sell the animal itself</strong> any time it isn&apos;t ready, for half its purchase price, to free
              the slot.
            </p>
          </Card>
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">Animal catalog</h3>
            <Table
              head={["Animal", "Cost", "Feed", "Cooldown", "Product", "Sell", "XP", "Lv."]}
              rows={[
                ["🐔 Chicken", 50, "2 Grain", "5min", "🥚 Egg", 8, 6, 1],
                ["🐑 Sheep", 120, "3 Hay", "15min", "🧶 Wool", 25, 16, 3],
                ["🐖 Pig", 200, "4 Mixed", "30min", "🍄 Truffle", 64, 35, 6],
                ["🐄 Cow", 350, "5 Hay", "1h", "🥛 Milk", 87, 50, 10],
                ["🐴 Horse", 600, "6 Pellets", "2h", "🧲 Horseshoe", 204, 70, 15],
              ]}
            />
            <p className="text-xs text-ink-soft">
              You have 6 Barn slots total. An animal that&apos;s mid-cooldown can also be finished instantly for 8 ⭐
              (or by watching an ad) instead of waiting.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">Premium Feed</h3>
            <p className="text-xs text-ink-soft">
              Bundles 3 stored animal products (any type, mixed is fine) into 1 Premium Feed via the Feed Mill for 150
              coins. Using it <strong>halves</strong> an animal&apos;s normal cooldown instead of restarting it at full
              length.
            </p>
          </Card>
        </Section>

        <Section
          id="orchard"
          title="🌳 Orchard"
          intro="A higher-level alternative to the crop-tile loop: plant a tree once, then collect fruit on a timer forever - no water, no re-planting, no risk of it dying."
        >
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">Tree catalog</h3>
            <Table
              head={["Tree", "Cost", "Regrow", "Fruit sell", "XP", "Lv."]}
              rows={[
                ["🍎 Apple Tree", "3,000", "30min", 15, 8, 10],
                ["🍊 Orange Tree", "8,000", "45min", 25, 14, 18],
                ["🥥 Coconut Tree", "20,000", "1h", 45, 24, 26],
                ["🍌 Banana Tree", "150,000", "1.5h", 150, 60, 35],
                ["🐉 Dragon Fruit Tree", "1,500,000", "2h", 800, 150, 45],
                ["🌟 Starfruit Tree", "12,000,000", "3h", "5,000", 400, 55],
              ]}
            />
            <p className="text-xs text-ink-soft">
              Appears in the Barn once you reach a tree&apos;s level, with 6 Orchard slots. Collecting fruit grants
              xp and immediately starts the next regrow cycle - the tree is a one-time purchase that keeps paying
              out. Collected fruit sits in Fruit Stock until you sell it.
            </p>
            <p className="text-xs text-ink-soft">
              Banana, Dragon Fruit, and Starfruit are a deliberate endgame coin sink for players who&apos;ve maxed
              everything else - each tier&apos;s payback period is intentionally longer than the last, so they&apos;re
              a status goal, not an efficient investment.
            </p>
            <p className="text-xs text-ink-soft">
              Want a different tree in a slot? Chop the current one down - it takes <strong>1 hour</strong> to come
              down and stops producing fruit the moment you start, even if it was ready to collect. Once the hour is
              up the slot is free for a new tree. Waiting can be skipped early for 8 ⭐ or by watching an ad.
            </p>
          </Card>
        </Section>

        <Section
          id="feedmill"
          title="🏭 Feed Mill"
          intro="Craft the feed each animal needs - most feeds cost coins AND crops from your Silo, so growing crops isn't just for selling."
        >
          <Card>
            <Table
              head={["Feed", "Cost", "Crops needed", "Craft time", "Yield"]}
              rows={[
                ["🌾 Grain", 10, "2 🌾 Wheat", "60s", "+5"],
                ["🌿 Hay", 15, "3 🌾 Wheat", "90s", "+5"],
                ["🍊 Mixed Feed", 25, "2 🌽 Corn", "150s", "+5"],
                ["🫘 Pellets", 40, "3 🌽 Corn", "240s", "+5"],
                ["🧺 Premium Feed", "150 + 3 products", "-", "instant", "+1"],
              ]}
            />
            <p className="pt-1 text-xs text-ink-soft">
              Crops are spent from whichever quality you have lowest first (normal before good/excellent/golden), so
              your best harvests stay available to sell.
            </p>
            <p className="pt-1 text-xs text-ink-soft">
              Selling an animal&apos;s raw product right after collecting it barely covers (or loses to) the feed cost
              - the real profit is in the <strong>Craft</strong> step below, which pays 2× instead of selling raw. The
              feed/crop cost is designed against the crafted price, not the instant-sell price.
            </p>
          </Card>
        </Section>

        <Section
          id="craft"
          title="🍳 Craft"
          intro="Turn 3 stored units of one animal's product into a single processed good worth more than selling the raw product."
        >
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">The math</h3>
            <p className="text-xs text-ink-soft">
              Crafting takes the same time as that animal&apos;s cooldown, and pays <strong>2×</strong> what selling the
              3 raw products instantly would have paid. Collecting the crafted item also grants xp (3× that
              animal&apos;s per-collection xp). A craft in progress can also be finished instantly for 8 ⭐ (or by
              watching an ad) instead of waiting.
            </p>
          </Card>
          <Card>
            <Table
              head={["From", "Crafted good", "Instant (3×)", "Crafted"]}
              rows={[
                ["🥚 Egg", "🍳 Omelette", 24, 48],
                ["🧶 Wool", "🧥 Sweater", 75, 150],
                ["🍄 Truffle", "🫙 Truffle Oil", 192, 384],
                ["🥛 Milk", "🧀 Cheese Wheel", 261, 522],
                ["🧲 Horseshoe", "🍀 Lucky Horseshoe", 612, 1224],
              ]}
            />
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">Fruit Craft</h3>
            <p className="text-xs text-ink-soft">
              Same math, using Orchard fruit instead of animal products - appears on this page once you&apos;ve
              reached a tree&apos;s level. A craft in progress can also be finished instantly for 8 ⭐ (or by watching
              an ad) instead of waiting.
            </p>
            <Table
              head={["From", "Crafted good", "Instant (3×)", "Crafted"]}
              rows={[
                ["🍎 Apple", "🥧 Apple Pie", 45, 90],
                ["🍊 Orange", "🍯 Orange Marmalade", 75, 150],
                ["🥥 Coconut", "🥛 Coconut Milk", 135, 270],
              ]}
            />
          </Card>
        </Section>

        <Section
          id="well"
          title="⛲ Well & Water"
          intro="The well fills your water tank on its own, around the clock - collect to move what's accumulated into your usable supply."
        >
          <Card>
            <h3 className="mb-2 text-sm font-semibold">Production by level</h3>
            <Table
              head={["Level", "Water/hour", "Upgrade cost"]}
              rows={[
                [1, 3, 100],
                [2, 5, 200],
                [3, 8, 300],
                [4, 12, 400],
                [5, 20, "—"],
              ]}
            />
            <p className="mt-2 text-xs text-ink-soft">Max level 5. Cost shown is to leave that level for the next one.</p>
          </Card>
          <Card>
            <h3 className="mb-2 text-sm font-semibold">Storage by level</h3>
            <Table
              head={["Level", "Capacity", "Upgrade cost"]}
              rows={[
                [1, 20, 100],
                [2, 40, 200],
                [3, 60, 300],
                [4, 80, 400],
                [5, 100, 500],
                [6, 120, 600],
                [7, 140, 700],
                [8, 160, "—"],
              ]}
            />
            <p className="mt-2 text-xs text-ink-soft">
              Max level 8 (160 water) - enough to water every tile on a fully expanded 12×12 grid in one pass.
            </p>
          </Card>
          <Card className="text-sm">
            <h3 className="mb-1 font-semibold">Running low?</h3>
            <p className="text-xs text-ink-soft">
              Refill your tank to full for 5 ⭐, or top it up 20 water at a time - either with coins (8 coins/unit) or
              free by watching an ad - never charged/credited for more than fits in your tank.
            </p>
          </Card>
        </Section>

        <Section id="silo" title="🧺 Silo" intro="Every harvested crop lands in the Silo, grouped by crop and quality, until you sell it.">
          <Card className="text-xs text-ink-soft">
            There&apos;s no storage limit beyond your farm&apos;s silo capacity. Sell a whole stack at once - each
            quality tier sells at its own multiplier (see the table under Crops).
          </Card>
          <Card className="text-xs text-ink-soft">
            Each stack shows an estimated coin value next to its quantity. A toggle at the top of the Silo card
            switches that estimate between selling directly here (quality-aware) and delivering the same crop to the
            current Export Contract instead (a flat 1.5× that ignores quality, doubled with an active Battle Pass) -
            useful for deciding which is worth more before you commit.
          </Card>
        </Section>

        <Section id="leveling" title="⭐ Leveling & XP" intro="Your farm level gates which crops and animals you can buy.">
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">The curve ramps up... then plateaus</h3>
            <p className="text-xs text-ink-soft">
              Level 1→2 costs <strong>250 xp</strong>, and each level after that costs <strong>1.2×</strong> the
              previous level&apos;s cost - early levels are fast, later ones get progressively harder. From{" "}
              <strong>level 45 onward, every level costs a flat 750,000 xp</strong>, forever - so there&apos;s always
              a next level to reach instead of the cost spiraling out of reach.
            </p>
            <Table
              head={["Level", "This step", "Total so far"]}
              rows={[
                ["1→2", 250, 250],
                ["2→3", 300, 550],
                ["3→4", 360, 910],
                ["5→6", 518, "~1,860"],
                ["10→11", "~1,290", "~6,730"],
                ["20→21", "~8,000", "~45,700"],
                ["30→31", "~49,400", "~295,500"],
                ["44→45", "~635,000", "~3.8M"],
                ["45→46", "750,000 (flat from here)", "~4.6M"],
                ["99→100", "750,000", "~45.8M"],
              ]}
            />
          </Card>
          <Card className="space-y-1 text-sm">
            <h3 className="font-semibold">Where xp comes from</h3>
            <p className="text-xs text-ink-soft">
              Harvesting a crop, collecting from an animal, and collecting a crafted good all grant xp - every time,
              whether you sell or keep what you collect. There&apos;s no xp from buying, feeding, selling the Silo, or
              selling an animal.
            </p>
          </Card>
        </Section>

        <Section id="coins" title="🪙 Coins" intro="You start with 150 coins. Spend on seeds, animals, feed, grid expansions, and well/storage upgrades.">
          <Card className="space-y-1 text-sm">
            <h3 className="font-semibold">Where coins come from</h3>
            <ul className="list-disc space-y-1 pl-4 text-xs text-ink-soft">
              <li>Selling crops from the Silo, animal products from the Barn, or crafted goods from Craft.</li>
              <li>Buying 100 coins for 10 ⭐ any time, from the Coins card&apos;s &quot;Get more&quot; button.</li>
              <li>Watching an ad, from a button below the Coins card, for 20 free coins up to 3 times a day.</li>
            </ul>
          </Card>
          <Card className="space-y-1 text-sm">
            <h3 className="font-semibold">Grid expansion</h3>
            <p className="text-xs text-ink-soft">
              Your farm starts at 3×3 tiles. Each expansion costs <strong>1,000 × your current grid size</strong> coins
              (3,000 for the first, 4,000 for the next, …), up to a max of 12×12.
            </p>
          </Card>
        </Section>

        <Section
          id="challenges"
          title="🎯 Challenges"
          intro="Two kinds of goals, both found under the Goals tab: daily tasks that reset every day, and permanent milestone ladders."
        >
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">📅 Daily (resets every day)</h3>
            <Table
              head={["Task", "Target", "Reward"]}
              rows={[
                ["🌾 Harvest crops", 10, "40 coins + 20 xp"],
                ["🐔 Collect from animals", 3, "50 coins + 25 xp"],
                ["💧 Water tiles", 5, "20 coins + 10 xp"],
                ["🍳 Collect crafted good", 1, "60 coins + 30 xp"],
                ["🧺 Sell 10 items", 10, "30 coins"],
              ]}
            />
            <p className="text-xs text-ink-soft">
              Progress tracks automatically as you play - the reward has to be claimed by hand once a task is done.
              Pay 8 ⭐ or watch an ad (2x button) right before claiming to double that reward.
            </p>
          </Card>
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">🏅 Milestones (permanent, one-time each)</h3>
            <Table
              head={["Track", "Tiers", "Based on"]}
              rows={[
                ["🌾 Harvester", "10 / 50 / 200 / 1,000", "lifetime crops harvested"],
                ["🐄 Rancher", "10 / 50 / 200", "lifetime animal collections"],
                ["🍳 Artisan", "5 / 25 / 100", "lifetime crafted goods collected"],
                ["⭐ Rising Star", "Lv.5 / 10 / 20 / 31 / 50", "farm level"],
                ["🧑‍🌾 Land Baron", "4×4 / 8×8 / 12×12", "grid size"],
                ["⛲ Well Master", "Lv.3 / 5", "well level"],
                ["🐾 Menagerie", "own all 5 animals at once", "one-time"],
                ["✨ Lucky Golden", "1 Golden-quality harvest", "one-time"],
                ["🛻 Exporter", "own Pickup / Box / Semi Truck", "vehicle owned"],
                ["📦 Logistics", "10 / 50 / 200", "lifetime export deliveries"],
                ["🌍 Trader", "1,000 / 5,000 / 20,000", "lifetime units exported"],
                ["🌳 Orchardist", "25 / 100 / 400", "lifetime fruit collected"],
                ["🥧 Preserver", "5 / 25 / 100", "lifetime crafted fruit goods collected"],
                ["🤝 Haggler", "10 / 50 / 200", "lifetime Market trades completed"],
              ]}
            />
            <p className="text-xs text-ink-soft">
              Each tier pays coins once, the first time you claim it - tiers never reset and never need to be repeated.
              Same as Daily Challenges, paying 8 ⭐ or watching an ad (2x) right before claiming doubles the coins.
            </p>
          </Card>
        </Section>

        <Section
          id="market"
          title="🤝 Market"
          intro="Trade items with other farmers - offer one item (or coins) for another."
        >
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">How it works</h3>
            <p className="text-xs text-ink-soft">
              The item you give is taken from your inventory the instant you create the offer - held safely so you can
              never accidentally spend something you already promised to trade. Cancel any time to get it back in
              full. If another farmer accepts, both sides swap immediately. You can have up to <strong>5 open offers</strong>{" "}
              at once.
            </p>
          </Card>
          <Card className="space-y-1 text-sm">
            <h3 className="font-semibold">What&apos;s tradeable</h3>
            <p className="text-xs text-ink-soft">
              Crops (by quality), animal products, crafted goods, feed, coins, water, raw Orchard fruit, and crafted
              fruit goods - any of those on either side of the trade, in any combination (e.g. 2 eggs for 2 potatoes,
              or 3 wool for 50 coins). Water you receive from a trade is capped at your tank&apos;s current capacity,
              same as any other way of gaining water.
            </p>
          </Card>
        </Section>

        <Section
          id="battlepass"
          title="🎫 Battle Pass"
          intro="A 30-day pass, paid in Telegram Stars, that doubles every tier reward alongside a free track everyone can climb."
        >
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">Tiers</h3>
            <p className="text-xs text-ink-soft">
              Pass xp comes from the exact same actions as regular xp (harvesting, collecting from animals, crafting,
              daily challenges) - at the same rate, tracked separately. Every 2,000 pass xp unlocks another tier, 60
              tiers total for this pass. Each tier pays a free reward in coins the moment you reach it, whether or not
              you&apos;ve subscribed.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">Getting the pass</h3>
            <p className="text-xs text-ink-soft">
              Paid with Telegram Stars, auto-renews every 30 days until cancelled. While active, every tier&apos;s
              reward is doubled - including tiers you reached and claimed the free reward for before subscribing,
              so subscribing late never costs you anything you&apos;ve already earned.
            </p>
          </Card>
        </Section>

        <Section
          id="export"
          title="🚛 Export Contracts"
          intro="A shared, global endgame activity: everyone works toward the same timed cargo order."
        >
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">Vehicles</h3>
            <Table
              head={["Vehicle", "Cost", "Cargo", "Cooldown", "Level"]}
              rows={[
                ["🛻 Pickup Truck", "5,000", "50", "5min", "20"],
                ["🚚 Box Truck", "25,000", "200", "7.5min", "28"],
                ["🚛 Semi Truck", "100,000", "600", "10min", "35"],
              ]}
            />
            <p className="text-xs text-ink-soft">
              You own one vehicle at a time - buying a bigger one replaces the smaller one. Its cargo capacity caps
              how much you can deliver in a single trip, not your total for the order - and each delivery puts your
              vehicle on cooldown, so a bigger truck&apos;s larger cargo actually means better throughput, not just
              a bigger single trip.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">How it works</h3>
            <p className="text-xs text-ink-soft">
              One order is active at a time, for everyone: a random country wants a random crop, with a target
              quantity (300-1,500) and a 2-hour window. Deliver crops from your Silo - up to your vehicle&apos;s
              cargo, your stock of that crop/quality, and whatever is still needed, per trip. You can make as many
              trips as you like while the order is still open, once your vehicle&apos;s cooldown from its last trip
              ends. You get paid immediately on every trip: coins at 1.5x that crop&apos;s sell price and 0.5x its
              xp per unit delivered, doubled with an active Battle Pass. If the order fills before time runs out,
              or the window expires unfilled, a fresh order opens right away. Orders never ask for a ⚠️ gamble crop
              (Ghost Pepper/Inferno Melon) - those never sit in your Silo to deliver in the first place.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">🏅 Top Suppliers (daily prize)</h3>
            <p className="text-xs text-ink-soft">
              The 5 farmers who deliver the most units across all orders in a UTC day get a coin + xp prize once
              that day ends: 2,000/1,000/500/200/100 coins for 1st through 5th (plus 1,000/500/250/100/50 xp),
              doubled with an active Battle Pass. Today&apos;s running ranking is visible live on the Export page
              before it pays out.
            </p>
          </Card>
        </Section>

        <Section
          id="pvp"
          title="⚔️ PVP"
          intro="Attack other farms - or AI bot farms - on a shared map to loot coins, xp, and raid tiles. Found in the main PVP tab."
        >
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">Tiers</h3>
            <Table
              head={["Tier", "Rating"]}
              rows={[
                ["🪵 Wood (Madeira)", "0+"],
                ["🥉 Bronze", "400+"],
                ["🥈 Silver (Prata)", "800+"],
                ["🥇 Gold (Ouro)", "1,200+"],
                ["💍 Platinum (Platina)", "1,600+"],
                ["💎 Diamond (Diamante)", "2,000+"],
                ["🔮 Master (Mestre)", "2,400+"],
                ["🏅 Grandmaster (Grão-Mestre)", "2,800+"],
                ["🏆 Champion (Campeão)", "3,200+"],
                ["👑 Legend (Lenda)", "3,600+"],
              ]}
            />
            <p className="text-xs text-ink-soft">
              Everyone starts at 0 rating (Wood). Winning or losing a battle moves your rating up or down - beating a
              much higher-tier opponent swings it a lot more than beating someone your own tier.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">Who you can attack</h3>
            <p className="text-xs text-ink-soft">
              You can only attack a tier <strong>equal to or higher</strong> than your own - never lower. A Bronze
              player can gamble on attacking a Diamond, but a Diamond can never farm a Bronze. This protects weaker
              and newer players by design, and means the very top tier only ever fights itself.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">Winning a battle</h3>
            <p className="text-xs text-ink-soft">
              You loot <strong>8% of the defender&apos;s coins</strong>, plus <strong>4% more per tier</strong> they&apos;re
              above you (capped at +24%, so a max of 32%) - floor 20 coins, hard cap 2,000. You also gain{" "}
              <strong>20 xp per defender tier</strong>. 30% of their occupied tiles get raided (crop destroyed, locked
              from replanting for 3h - shown as 🔥 on the grid), and if they own 3+ animals there&apos;s a 50% chance
              one is killed outright. Attacking a bot farm instead loots a flat coin amount scaled to its tier and
              never touches real tiles or animals.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">Losing a battle, and shields</h3>
            <p className="text-xs text-ink-soft">
              Lose as an attacker and you get nothing, though your rating still moves a little. Lose as a defender
              and you&apos;re hit with everything above, then get a <strong>3-hour shield</strong> - you can&apos;t be
              targeted by anyone while it&apos;s up. A successful defense doesn&apos;t grant a shield, so you can be
              probed again right away.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">⚡ Attack energy</h3>
            <p className="text-xs text-ink-soft">
              Each attack attempt - win or lose - costs 1 energy, out of a maximum of 5. Energy regenerates +1 every
              2 hours on its own, so you always have some back by the time you check in again.
            </p>
          </Card>
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">🛡️ Defense upgrades</h3>
            <Table
              head={["Upgrade", "Tiers (cost)", "Bonus"]}
              rows={[
                ["🧱 Fence", "300 / 1,200 / 4,000", "+5 / +15 / +35 defense"],
                ["🐕 Guard Dog", "150", "+8 defense"],
                ["🐗 Wild Boars", "500 / 2,000 / 7,000", "+10 / +25 / +60 defense"],
                ["📷 Camera System", "800 / 3,000 / 10,000", "+8% / +15% / +25% defense"],
                ["🧑‍🌾 Caretaker", "1,000 / 4,000", "+12 / +30 defense, shortens a raid-lock to 2.25h / 1.5h"],
                ["🛡️ Mercenary Guard", "1,500 / 6,000 / 20,000", "+15 / +40 / +90 defense"],
              ]}
            />
          </Card>
          <Card className="space-y-2">
            <h3 className="text-sm font-semibold">⚔️ Attack upgrades</h3>
            <Table
              head={["Upgrade", "Tiers (cost)", "Bonus"]}
              rows={[
                ["📡 Jammer", "800 / 3,000 / 10,000", "+8% / +15% / +25% attack"],
                ["⚔️ Arsenal", "500 / 2,000 / 7,000", "+10 / +25 / +60 attack"],
                ["🏹 Raider Mercenary", "1,500 / 6,000 / 20,000", "+15 / +40 / +90 attack"],
                ["🐺 Trained Wolves", "400 / 1,600", "+8 / +20 attack"],
                ["🎯 Scout Drone", "600", "Reveals a target's exact defense power before you attack"],
                ["💣 Siege Kit", "2,000 / 8,000", "Raises tile-raid % to 40% / 50% and animal-kill chance to 75% / 100%"],
              ]}
            />
            <p className="text-xs text-ink-soft">
              Attack upgrades only count when you&apos;re attacking; defense upgrades only count when you&apos;re the
              one being attacked. Buy a tier&apos;s next step only after owning the one before it.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">Protection (Telegram Stars)</h3>
            <p className="text-xs text-ink-soft">
              <strong>Extend Shield (5 ⭐)</strong> adds 2h if you&apos;re already shielded, or grants a fresh 3h
              shield if you&apos;re not. <strong>War Insurance (8 ⭐)</strong> caps your next loss&apos;s coin loss at
              50 and blocks any animal kill (tiles can still be raided) - consumed automatically the next time you
              lose as a defender. <strong>Truce (10 ⭐)</strong> grants a fresh 3h shield on demand, any time, even if
              you weren&apos;t just attacked.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">🤖 Bot farms</h3>
            <p className="text-xs text-ink-soft">
              Some map pins are AI-controlled bot farms, spread across every tier so there&apos;s always someone to
              fight even while the player base is small. All 20 bot farms reset completely at UTC midnight - new
              names, tiers, and defense stats. Bots can be attacked and shielded just like real players, but they
              never attack first.
            </p>
          </Card>
          <Card className="space-y-2 text-sm">
            <h3 className="font-semibold">🏆 Ranking</h3>
            <p className="text-xs text-ink-soft">
              The Ranking tab (from the PVP page) lists the top 50 players by PVP rating, with your own rank shown
              below it even if you&apos;re not in the top 50. Bot farms never appear here - only real players.
            </p>
          </Card>
        </Section>

        <Section
          id="themes"
          title="🎨 Farm Themes"
          intro="A purely cosmetic coin sink for when everything else is maxed out - no gameplay effect at all."
        >
          <Card className="space-y-2 text-sm">
            <Table
              head={["Theme", "Cost"]}
              rows={[
                ["🌿 Classic Meadow", "Free"],
                ["🍁 Autumn Harvest", "5,000"],
                ["❄️ Winter Frost", "5,000"],
                ["⚫ Midnight Harvest", "7,500"],
              ]}
            />
            <p className="text-xs text-ink-soft">
              Pick one from Profile. You can own several at once and switch between them any time for free - buying
              one is a one-time cost, switching isn&apos;t.
            </p>
          </Card>
        </Section>

        <Section id="tips" title="💡 Tips">
          <Card>
            <ul className="list-disc space-y-2 pl-4 text-xs text-ink-soft">
              <li>
                <strong className="text-ink">Craft beats instant selling, every time.</strong> It always pays exactly
                2× the instant-sell value for the same 3 products, plus bonus xp - the only cost is the wait.
              </li>
              <li>
                <strong className="text-ink">Water tiles as soon as you plant.</strong> It&apos;s free to remember and
                costly to forget: an unwatered tile wilts the instant its grow timer ends.
              </li>
              <li>
                <strong className="text-ink">Balance well level vs. storage.</strong> Check in rarely? Prioritize
                storage. Check in often? Prioritize level for a faster hourly rate.
              </li>
              <li>
                <strong className="text-ink">Premium Feed roughly doubles an animal&apos;s throughput</strong> (half
                cooldown) for 3 products + 150 coins.
              </li>
              <li>
                <strong className="text-ink">High-level animals are very xp-dense.</strong> One Horse collection (70
                xp) beats ten Wheat harvests (5 xp each).
              </li>
            </ul>
          </Card>
        </Section>
      </div>
    </div>
  );
}
