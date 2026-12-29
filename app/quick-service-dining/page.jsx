import { GuideLayout, Section, Tip } from "../GuideLayout";

export const metadata = {
  title: "Best quick-service food at Disney World",
  description: "A park-by-park list of the quick-service meals worth planning around at Disney World, and how to spend dining plan credits so you're not wasting them.",
  alternates: { canonical: "/quick-service-dining" },
  openGraph: {
    type: "article",
    siteName: "Wished",
    locale: "en_GB",
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Wished" }],
    url: "/quick-service-dining",
    title: "Best quick-service food at Disney World",
    description: "A park-by-park list of the quick-service meals worth planning around at Disney World, and how to spend dining plan credits so you're not wasting them.",
  },
  twitter: {
    card: "summary_large_image",
    images: ["/opengraph-image.png"],
    title: "Best quick-service food at Disney World",
    description: "A park-by-park list of the quick-service meals worth planning around at Disney World, and how to spend dining plan credits so you're not wasting them.",
  },
};

export default function QuickServiceDiningPage() {
  return (
    <GuideLayout
      active="/quick-service-dining"
      eyebrow="The Guide"
      title="Getting the most out of your quick service dining plan"
      intro="On a long trip you'll eat most of your meals at quick-service counters, and you'll hit each park three or four times — so one short list of favourites won't last the fortnight. Here's the park-by-park bench we actually use, plus how to spend your credits so you're not throwing money away."
    >
      <Section heading="How to play it">
        <p>
          Two ideas do most of the work. First, <strong>anchor one top pick per visit and fill the
          rest from the bench.</strong> Each park has a handful of meals worth planning around, and a
          set of reliable fillers so you never repeat yourself. Build each day around one anchor and
          you'll eat well all fortnight without eating the same thing twice.
        </p>
        <p>
          Second, <strong>spend your credits where they're worth the most.</strong> A quick-service
          credit is fixed-value — it's the same credit whether you spend it on an $11 burger or a $29
          entrée — so burning one on the cheap thing is money straight down the drain. Put your meal
          credits on the priciest plates (the bigger Galaxy's Edge dishes,
          Polite Pig at the Springs) and pay cash for the burgers. Save snack credits for the
          treats where the cash price stings most — the Pongu Lumpia, Dole Whips, a Citrus Swirl, a
          Gideon's cookie — not a bottle of water.
        </p>
        <Tip label="Beat the lunch crush">
          Mobile-order everything through the app, and place the order at around 11:00 or 13:00
          rather than dead-on noon. You skip the worst of the queue and your food's ready when you
          are. And spread your Dole Whip stops across the trip — one a day beats four on day one.
        </Tip>
      </Section>

      <Section heading="Magic Kingdom">
        <p>
          The weakest food park, honestly — so lean on a few dependable anchors and the snacks, and
          don't expect fireworks from the hot food.
        </p>
        <ul className="list-none space-y-2 pl-0">
          <li>
            <strong>Columbia Harbour House</strong> (Liberty Square) — seafood, salads and chicken,
            all indoors in air conditioning. The best quality-and-value in the park.
          </li>
          <li>
            <strong>Pecos Bill Tall Tale Inn</strong> (Frontierland) — loaded nachos and rice bowls,
            generous portions, and plenty of indoor seating.
          </li>
        </ul>
        <p>
          For the bench: <strong>Casey's Corner</strong> on Main Street (hot dogs and corn-dog
          nuggets, classic and central), <strong>Pinocchio Village Haus</strong> (flatbreads, pasta
          and mac &amp; cheese, with indoor seating over "it's a small world"), and
          <strong> Cosmic Ray's Starlight Café</strong> when the group can't agree — fine, not
          exciting.
        </p>
        <p>
          The snacks are where Magic Kingdom earns it: the iconic <strong>Dole Whip or pineapple
          float</strong> at Aloha Isle (worth the queue once), a fresh-fruit or Nutella waffle from
          <strong> Sleepy Hollow</strong>, the rotating <strong>loaded tots</strong> at Friar's Nook,
          and a <strong>Citrus Swirl</strong> at Sunshine Tree Terrace. For a drink, the signature
          pour is <strong>LeFou's Brew</strong> at Gaston's Tavern — frozen apple and toasted
          marshmallow.
        </p>
        <Tip label="Skip">
          Tomorrowland Terrace is seasonal and forgettable, and Cosmic Ray's hot food beyond the
          basics isn't worth your credit.
        </Tip>
      </Section>

      <Section heading="EPCOT">
        <p>
          The strong one. The proper sit-down-quality quick bites live around World Showcase, so come
          hungry and graze your way around the lagoon.
        </p>
        <ul className="list-none space-y-2 pl-0">
          <li>
            <strong>Regal Eagle Smokehouse</strong> (American Adventure) — proper BBQ, brisket and
            ribs in solid portions. The no-overthinking full meal.
          </li>
          <li>
            <strong>Sunshine Seasons</strong> (The Land) — the variety play: rotisserie, Asian
            noodles and genuinely good salads, open all day.
          </li>
          <li>
            <strong>Katsura Grill</strong> (Japan) — teriyaki, ramen and sushi in a quiet garden
            setting.
          </li>
        </ul>
        <p>
          Then work the World Showcase bites: <strong>Les Halles Boulangerie</strong> in France
          (croissants, quiche, éclairs — excellent and underrated as a light meal),
          <strong> Kringla Bakeri</strong> in Norway (School Bread and lefse, a cult favourite),
          <strong> Sommerfest</strong> in Germany (bratwurst and noodle gratin, with Werther's next
          door at Karamell-Küche), and <strong>La Cantina de San Angel</strong> in Mexico (empanadas
          and the Taco Trio, with lagoon-front seating).
        </p>
        <p>
          For snacks, the standouts to spread across visits are the France croissant and macarons and
          Norway's School Bread, plus a Scotch egg at the UK's Rose &amp; Crown and a funnel cake at
          American Adventure. To drink, do a pour around the lagoon — a properly poured Guinness at
          Rose &amp; Crown, or frozen slushies through World Showcase.
        </p>
        <Tip label="During Food &amp; Wine">
          When the festival's on, the booths around the World beat most of the permanent counters.
          Eat your way around the festival instead.
        </Tip>
      </Section>

      <Section heading="Hollywood Studios">
        <p>
          Fewer options, but strong quality — and Galaxy's Edge carries the park.
        </p>
        <ul className="list-none space-y-2 pl-0">
          <li>
            <strong>Docking Bay 7</strong> (Galaxy's Edge) — the most creative food and the best
            overall counter in the park.
          </li>
          <li>
            <strong>Ronto Roasters, the Ronto Wrap</strong> (Galaxy's Edge) — widely rated the single
            best quick-service item in the whole park.
          </li>
          <li>
            <strong>Woody's Lunch Box</strong> (Toy Story Land) — the BBQ Brisket Melt, totchos and a
            strong breakfast. A family favourite.
          </li>
        </ul>
        <p>
          For the bench: <strong>Backlot Express</strong> (the most seating and air conditioning in
          the park), <strong>ABC Commissary</strong> (central and indoor), and
          <strong> Catalina Eddie's and Rosie's</strong> on Sunset Boulevard for quick pizza and
          burgers. The novelty drink that actually tastes good is the <strong>Blue or Green Milk</strong>
          at the Milk Stand — plant-based — and Woody's totchos and Lunch Box Tart are the snack picks
          worth a stop.
        </p>
        <Tip label="Skip">
          PizzeRizzo — limited menu, and the default-last choice for a reason.
        </Tip>
      </Section>

      <Section heading="Animal Kingdom">
        <p>
          The best snacks of any park, and Satu'li Canteen is a top-five counter on the whole
          property.
        </p>
        <ul className="list-none space-y-2 pl-0">
          <li>
            <strong>Satu'li Canteen</strong> (Pandora) — build-your-own bowls with beef, chicken,
            shrimp or tofu, ample indoor seating, and immersive theming.
          </li>
          <li>
            <strong>Flame Tree Barbecue</strong> (Discovery Island) — ribs and pulled pork better
            than anything comparable at Studios, with riverside seating.
          </li>
          <li>
            <strong>Yak &amp; Yeti Local Food Cafes</strong> (Asia) — honey-sesame chicken and egg
            rolls; the Asian-inspired pick.
          </li>
        </ul>
        <p>
          Bench options are <strong>Pizzafari</strong> (pizza and flatbreads, indoor AC, dependable
          for picky eaters) and <strong>Harambe Market</strong> (burgers, fries and chicken strips).
          But the snacks are the real reason to be here: the <strong>Pongu Lumpia</strong> at Pongu
          Pongu — a pineapple cream-cheese spring roll, the standout snack on property — a
          <strong> Dole Whip</strong> at Tamu Tamu (spiked options too), seasoned fries and dumplings
          at <strong>Mr. Kamal's</strong>, and the new <strong>7-Layer Bar</strong> at Kusafiri. To
          drink, the <strong>Night Blossom</strong> at Pongu Pongu (apple and desert-pear limeade with
          boba), Joffrey's near Yak &amp; Yeti for coffee, or Nomad Lounge for a sit-down cocktail and
          small plates.
        </p>
      </Section>

      <Section heading="Disney Springs">
        <p>
          No park ticket needed — which makes the Springs the play for arrival day, departure day and
          rest days, when you don't want to burn a park visit on a meal.
        </p>
        <ul className="list-none space-y-2 pl-0">
          <li>
            <strong>Morimoto Asia Street Food</strong> — the best quick-service Asian on property:
            kimchi ramen, char-siu baby-rib bowl, spicy pork-belly bun.
          </li>
          <li>
            <strong>The Polite Pig</strong> — elevated BBQ and artisan sides; the Butcher Board for
            two is one of the best dining-plan values anywhere.
          </li>
          <li>
            <strong>D-Luxe Burger</strong> — the best burgers at the Springs, with proper hand-cut
            fries.
          </li>
          <li>
            <strong>Chicken Guy!</strong> — Guy Fieri's tenders with twenty-plus house sauces; the
            chopped salad is huge.
          </li>
        </ul>
        <p>
          For quicker bites: <strong>BB Wolf's Sausage Co.</strong> (the Texas chili-cheese dog, or
          the Hawaiian dog with pineapple, Spam and teriyaki), <strong>Earl of Sandwich</strong>
          (hot sandwiches and soups, reliable and good value), and <strong>The Basket at Wine Bar
          George</strong> for charcuterie al fresco. And for sweets, <strong>Gideon's Bakehouse</strong>
          is the one — almost-half-pound cookies and a nightly Hot Cookie Hour, though expect a
          virtual queue, so join it early. Vivoli gelato and Amorette's Patisserie are the refined
          stops, and Six Ravens is a new grab-and-go from the Gideon's team worth a look if it's open
          during your stay.
        </p>
      </Section>

      <Section heading="The short version">
        <p>
          Anchor one top pick per visit and fill the rest from the bench. Put your meal credits on the
          dearest plates and pay cash for the cheap ones. Save snack credits for the treats, not the
          water. Mobile-order at 11 or 1, and keep Disney Springs in your back pocket for the days
          you're not in a park.
        </p>
        <p>
          When you build a plan on Wished, we factor your dining choice and the parks you're visiting
          into each day — so you'll know roughly where you're eating before you've left home, with the
          good stuff planned around rather than stumbled into.
        </p>
      </Section>
    </GuideLayout>
  );
}
