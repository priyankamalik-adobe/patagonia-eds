/* eslint-disable */
/* global WebImporter */

/**
 * Patagonia cleanup transformer (template: brand-landing).
 *
 * beforeTransform (removals only; catalog selectors were captured with chrome in place):
 *   1. Replay payload.template.pageCleanup for the current page (selector must match exactly one element).
 *   2. Apply catalog cleanup.rules[] outside <main>, only on pages NOT listed in catalog cleanup.pages.
 *   3. Remove the brand value-pillar strip (main > div > div.content-asset containing an "ironclad" img).
 * afterTransform: remove site chrome and non-authorable elements.
 */

const CLEANUP_RULES = [
  '[id*="onetrust"]',
  'body [class*="overlay"]:not(nav *)',
  'body [class*="modal"]:not(nav *)',
  'body [class*="popup"]:not(nav *)',
];

// Pages listed in catalog-template.json cleanup.pages (normalized: origin + path, no trailing slash).
// Generic CLEANUP_RULES are skipped on these pages (their page-specific cleanup is replayed instead).
const CLEANUP_PAGES = new Set(
[
    "https://www.patagonia.com/actionworks/about",
    "https://www.patagonia.com/activism",
    "https://www.patagonia.com/activism/home-planet-fund.html",
    "https://www.patagonia.com/ambassadors/climbing/zoe-hart.html",
    "https://www.patagonia.com/b-lab.html",
    "https://www.patagonia.com/big-water-foul-weather-jacket-bibs",
    "https://www.patagonia.com/books/life-lived-wild",
    "https://www.patagonia.com/business-unusual",
    "https://www.patagonia.com/business-unusual/careers/careers-detail.html",
    "https://www.patagonia.com/business-unusual/core-values/core-values.html",
    "https://www.patagonia.com/business-unusual/family-business/family-business.html",
    "https://www.patagonia.com/buy-less-demand-more",
    "https://www.patagonia.com/climate-crisis",
    "https://www.patagonia.com/climate-goals",
    "https://www.patagonia.com/climbing",
    "https://www.patagonia.com/climbing/tommy-caldwell-newsletter",
    "https://www.patagonia.com/conservation-alliance.html",
    "https://www.patagonia.com/consumer-guide/responsible-down.html",
    "https://www.patagonia.com/consumer-guide/responsible-shopping.html",
    "https://www.patagonia.com/consumer-guide/shop-informed.html",
    "https://www.patagonia.com/corporate-partnership-pages",
    "https://www.patagonia.com/environmental-responsibility-materials",
    "https://www.patagonia.com/fair-factories-clearinghouse.html",
    "https://www.patagonia.com/family-business-on-site-child-care-pages",
    "https://www.patagonia.com/family-business",
    "https://www.patagonia.com/films/public-trust",
    "https://www.patagonia.com/films/run-to",
    "https://www.patagonia.com/forra-wading-boots",
    "https://www.patagonia.com/free-wall-kit",
    "https://www.patagonia.com/gift-guide/nav",
    "https://www.patagonia.com/guides/care-repair/wader-wash-care-and-repair",
    "https://www.patagonia.com/guides/care-repair/wader-wash-care-and-repair/page-folder-wader-wash-care-and-repair.html",
    "https://www.patagonia.com/how-we-fund",
    "https://www.patagonia.com/industrial-hemp",
    "https://www.patagonia.com/internships",
    "https://www.patagonia.com/jp-homepage-slider-images.html",
    "https://www.patagonia.com/kitesurfing",
    "https://www.patagonia.com/marine-protected-areas.html",
    "https://www.patagonia.com/netplus",
    "https://www.patagonia.com/oia-eco-working-group.html",
    "https://www.patagonia.com/one-percent-for-the-planet.html",
    "https://www.patagonia.com/our-business.html",
    "https://www.patagonia.com/our-footprint",
    "https://www.patagonia.com/our-footprint/biobased-polyester.html",
    "https://www.patagonia.com/our-footprint/corporate-social-responsibility-history.html",
    "https://www.patagonia.com/our-footprint/h2no-performance-standard.html",
    "https://www.patagonia.com/our-footprint/infinna-fiber.html",
    "https://www.patagonia.com/our-footprint/mamata.html",
    "https://www.patagonia.com/our-footprint/pfas.html",
    "https://www.patagonia.com/our-footprint/working-with-factories.html",
    "https://www.patagonia.com/our-footprint/working-with-mills.html",
    "https://www.patagonia.com/our-grants-investments.html",
    "https://www.patagonia.com/our-people",
    "https://www.patagonia.com/our-responsibility-programs.html",
    "https://www.patagonia.com/our-team",
    "https://www.patagonia.com/page-folder-climbing.html",
    "https://www.patagonia.com/page-folder-free-wall-kit.html",
    "https://www.patagonia.com/page-folder-gift-guide.html",
    "https://www.patagonia.com/page-folder-innovation-unusual.html",
    "https://www.patagonia.com/page-folder-powslayer-freeride-kit.html",
    "https://www.patagonia.com/page-folder-psi-vest-purchasing.html",
    "https://www.patagonia.com/page-folder-quality.html",
    "https://www.patagonia.com/page-folder-worth-it.html",
    "https://www.patagonia.com/page-folder-yulex-wetsuits.html",
    "https://www.patagonia.com/patagonia-alto-las-condes-santiago-chile/store_1416865252.html",
    "https://www.patagonia.com/patagonia-buenos-aires-argentina/store_924603521.html",
    "https://www.patagonia.com/patagonia-burleigh-heads-australia/store_1865748485.html",
    "https://www.patagonia.com/patagonia-chiba-ichinomiya-outlet-japan/store_164343035.html",
    "https://www.patagonia.com/patagonia-concepcion-chile/store_341083539.html",
    "https://www.patagonia.com/patagonia-coyhaique-chile/store_1000887927.html",
    "https://www.patagonia.com/patagonia-cusco-peru/store_1758643529.html",
    "https://www.patagonia.com/patagonia-daegu-chilgok-korea/store_206469445.html",
    "https://www.patagonia.com/patagonia-daegu-daebong-korea/store_924603366.html",
    "https://www.patagonia.com/patagonia-dobong-seoul-korea/store_837358536.html",
    "https://www.patagonia.com/patagonia-fukuoka-japan/store_924604588.html",
    "https://www.patagonia.com/patagonia-futakotamagawa-japan/store_399347574.html",
    "https://www.patagonia.com/patagonia-garosugil-seoul-korea/store_2129093300.html",
    "https://www.patagonia.com/patagonia-hakuba-outlet-japan/store_164327220.html",
    "https://www.patagonia.com/patagonia-hiroshima-japan/store_1845547797.html",
    "https://www.patagonia.com/patagonia-kamakura-japan/store_924604452.html",
    "https://www.patagonia.com/patagonia-kanda-japan/store_924604488.html",
    "https://www.patagonia.com/patagonia-karuizawa-outlet-japan/store_164327230.html",
    "https://www.patagonia.com/patagonia-kobe-japan/store_924604466.html",
    "https://www.patagonia.com/patagonia-kyoto-japan/store_164344596.html",
    "https://www.patagonia.com/patagonia-mall-sport-santiago-chile/store_1732897917.html",
    "https://www.patagonia.com/patagonia-manly-australia/store_1865748486.html",
    "https://www.patagonia.com/patagonia-nagoya-japan/store_924604232.html",
    "https://www.patagonia.com/patagonia-osaka-japan/store_924604522.html",
    "https://www.patagonia.com/patagonia-osaka-nakanoshima-outlet-japan/store_399347575.html",
    "https://www.patagonia.com/patagonia-osaka-umeda-japan/store_umeda.html",
    "https://www.patagonia.com/patagonia-outlet-santiago-chile/store_1000704530.html",
    "https://www.patagonia.com/patagonia-portal-la-dehesa-santiago-chile/store_924604341.html",
    "https://www.patagonia.com/patagonia-portal-temuco-chile/store_1416865251.html",
    "https://www.patagonia.com/patagonia-pucon-chile/store_1001276415.html",
    "https://www.patagonia.com/patagonia-puerto-varas-chile/store_1732897919.html",
    "https://www.patagonia.com/patagonia-sapporo-japan/store_sapporo.html",
    "https://www.patagonia.com/patagonia-sendai-japan/store_943024081.html",
    "https://www.patagonia.com/patagonia-shibuya-japan/store_924604555.html",
    "https://www.patagonia.com/patagonia-sydney-australia/store_1507382718.html",
    "https://www.patagonia.com/patagonia-tokyo-gate-city-ohsaki-japan/store_1049259465.html",
    "https://www.patagonia.com/patagonia-tokyo-harajyuku-outlet-japan/store_924604566.html",
    "https://www.patagonia.com/patagonia-tokyo-kichijoji-japan/store_164343492.html",
    "https://www.patagonia.com/patagonia-tokyo-kyobashi-japan/store_kyobashi.html",
    "https://www.patagonia.com/patagonia-tokyo-mejiro-japan/store_924604510.html",
    "https://www.patagonia.com/patagonia-yokohama-kannai-japan/store_924604499.html",
    "https://www.patagonia.com/pheasant-tail-simplicity",
    "https://www.patagonia.com/powslayer-freeride-kit",
    "https://www.patagonia.com/pro-contact.html",
    "https://www.patagonia.com/pro-faq.html",
    "https://www.patagonia.com/pro-landing.html",
    "https://www.patagonia.com/product-care",
    "https://www.patagonia.com/provisions/explore",
    "https://www.patagonia.com/psi-vest-purchasing.html",
    "https://www.patagonia.com/repairs",
    "https://www.patagonia.com/social-responsibility",
    "https://www.patagonia.com/store/patagonia-torquay-australia/store_1049258886.html",
    "https://www.patagonia.com/stores/at/innsbruck/maria-theresien-str-57/store_innsbruck.html",
    "https://www.patagonia.com/stores/ca/palo-alto/525-alma-street/store_paloalto.html",
    "https://www.patagonia.com/stores/ca/pasadena/47-north-fair-oaks-avenue/store_pasadena.html",
    "https://www.patagonia.com/stores/ca/san-diego/2185-san-elijo-avenue/store_sandiego.html",
    "https://www.patagonia.com/stores/ca/san-francisco/770-north-point/store_sanfrancisco.html",
    "https://www.patagonia.com/stores/ca/santa-cruz/415-river-street-c/store_santacruz.html",
    "https://www.patagonia.com/stores/ca/santa-monica/1345-3rd-street/store_santamonica.html",
    "https://www.patagonia.com/stores/ca/ventura/235-west-santa-clara-street/store_ventura.html",
    "https://www.patagonia.com/stores/canada/kelowna/502-bernard-ave/store_kelowna.html",
    "https://www.patagonia.com/stores/canada/toronto/500-king-st-w/store_toronto.html",
    "https://www.patagonia.com/stores/canada/vancouver/1994-w-4th-ave/store_vancouver.html",
    "https://www.patagonia.com/stores/co/boulder/1630-pearl-street/store_boulder.html",
    "https://www.patagonia.com/stores/co/boulder/2600-walnut-street/store_denver.html",
    "https://www.patagonia.com/stores/co/telluride/200-colorado-avenue/store_telluride.html",
    "https://www.patagonia.com/stores/cz/praha/revolucni-1-655/store_prague.html",
    "https://www.patagonia.com/stores/dc/washington-dc/1048-wisconsin-avenue-northwest/store_washingtondc.html",
    "https://www.patagonia.com/stores/de/berlin/munzstrasse-10/store_berlin.html",
    "https://www.patagonia.com/stores/de/munchen/leopoldstr-47/store_munich.html",
    "https://www.patagonia.com/stores/fr/chamonix/249-rue-paccard/store_chamonix.html",
    "https://www.patagonia.com/stores/ga/atlanta/124-krog-st-ne/store_atlantabeltline.html",
    "https://www.patagonia.com/stores/ga/atlanta/34-east-andrews-drive/store_atlanta.html",
    "https://www.patagonia.com/stores/gb/manchester/51-king-street/store_manchester.html",
    "https://www.patagonia.com/stores/hi/haleiwa/north-shore-66-250-kamehameha-highway/store_haleiwa.html",
    "https://www.patagonia.com/stores/hi/haleiwa/north-shore-66-252-kamehameha-highway/store_haleiwa-brand.html",
    "https://www.patagonia.com/stores/hi/honolulu/535-ward-ave/store_honolulu.html",
    "https://www.patagonia.com/stores/ie/dublin/24-26-exchequer-street/store_dublin.html",
    "https://www.patagonia.com/stores/il/chicago/1115-west-fulton-market/store_fultonmarket.html",
    "https://www.patagonia.com/stores/il/chicago/48-e-walton-street/store_magmile.html",
    "https://www.patagonia.com/stores/it/cortina/via-cesare-battisti-2-4/store_cortina.html",
    "https://www.patagonia.com/stores/it/milano/corso-garibaldi-127/store_milan.html",
    "https://www.patagonia.com/stores/it/montebelluna/via-feltrina-nuova-43/store_montebelluna.html",
    "https://www.patagonia.com/stores/ma/boston/346-newbury-street/store_boston.html",
    "https://www.patagonia.com/stores/ma/cambridge/39-brattle-st/store_cambridge.html",
    "https://www.patagonia.com/stores/md/baltimore/700-s-caroline-street/store_baltimore.html",
    "https://www.patagonia.com/stores/me/freeport/100-main-street/store_freeport.html",
    "https://www.patagonia.com/stores/mn/saint-paul/1648-grand-avenue/store_saintpaul.html",
    "https://www.patagonia.com/stores/mt/dillon/34-north-idaho-street/store_dillon.html",
    "https://www.patagonia.com/stores/nc/charlotte/101-west-worthington-avenue-180/store_charlotte.html",
    "https://www.patagonia.com/stores/nl/amsterdam/singel-465/store_amsterdam.html",
    "https://www.patagonia.com/stores/nv/reno/130-south-center-street/store_reno.html",
    "https://www.patagonia.com/stores/ny/brooklyn/70-n-6-street/store_brooklyn.html",
    "https://www.patagonia.com/stores/ny/new-york-city/426-columbus-avenue/store_upperwestside.html",
    "https://www.patagonia.com/stores/ny/new-york-city/61-63-crosby-street/store_soho.html",
    "https://www.patagonia.com/stores/or/portland/1106-west-burnside-ave/store_portland.html",
    "https://www.patagonia.com/stores/pa/ardmore/61-anderson-avenue/store_mainline.html",
    "https://www.patagonia.com/stores/pa/pittsburgh/5509-walnut-street/store_pittsburgh.html",
    "https://www.patagonia.com/stores/se/stockholm/kungsgatan-1/store_stockholm.html",
    "https://www.patagonia.com/stores/tn/nashville/601-overton-street/store_nashville.html",
    "https://www.patagonia.com/stores/tx/austin/316-congress-avenue/store_austin.html",
    "https://www.patagonia.com/stores/ut/salt-lake-city/2292-south-highland-drive/store_saltlakecity.html",
    "https://www.patagonia.com/stores/va/alexandria/1815-king-street/store_alexandria.html",
    "https://www.patagonia.com/stores/wa/seattle/2100-first-avenue/store_seattle.html",
    "https://www.patagonia.com/stories/86231/video-86231.html",
    "https://www.patagonia.com/stories/a-line-across-the-sky/video-79842.html",
    "https://www.patagonia.com/stories/a-net-plus/video-88657.html",
    "https://www.patagonia.com/stories/artifishal/video-79192.html",
    "https://www.patagonia.com/stories/becoming-ruby/video-85848.html",
    "https://www.patagonia.com/stories/blue-heart/video-79228.html",
    "https://www.patagonia.com/stories/bring-hemp-home-colorado/video-96711.html",
    "https://www.patagonia.com/stories/butler-farms/video-79520.html",
    "https://www.patagonia.com/stories/connected-by-water/video-94086.html",
    "https://www.patagonia.com/stories/corriendo-para-salvar-una-cuenca-run-to-save-a-watershed/video-101876.html",
    "https://www.patagonia.com/stories/culture/community/daughter-of-the-sea/video-138299.html",
    "https://www.patagonia.com/stories/culture/community/game-hawker/video-116365.html",
    "https://www.patagonia.com/stories/culture/food/a-farm-grows-in-the-jungle/story-79503.html",
    "https://www.patagonia.com/stories/culture/food/chasing-a-flavor/story-91715.html",
    "https://www.patagonia.com/stories/culture/undammed/video-148718.html",
    "https://www.patagonia.com/stories/culture/we-can-get-there-from-here/video-148814.html",
    "https://www.patagonia.com/stories/culture/workwear/home-grown/video-141549.html",
    "https://www.patagonia.com/stories/culture/workwear/legacy-regenerated/video-128980.html",
    "https://www.patagonia.com/stories/culture/workwear/reframed/video-117725.html",
    "https://www.patagonia.com/stories/culture/workwear/the-green-buffalo/video-154708.html",
    "https://www.patagonia.com/stories/damnation/video-79847.html",
    "https://www.patagonia.com/stories/dirt-magic/video-86291.html",
    "https://www.patagonia.com/stories/district-15/video-79223.html",
    "https://www.patagonia.com/stories/done-in-r1/video-86173.html",
    "https://www.patagonia.com/stories/eli/video-79252.html",
    "https://www.patagonia.com/stories/episode-2-run-to-be-visible/video-103813.html",
    "https://www.patagonia.com/stories/estado-salmonero/video-79855.html",
    "https://www.patagonia.com/stories/fair-trade-the-first-step/video-86347.html",
    "https://www.patagonia.com/stories/fishpeople/video-85502.html",
    "https://www.patagonia.com/stories/foothills/video-79844.html",
    "https://www.patagonia.com/stories/force/video-85544.html",
    "https://www.patagonia.com/stories/free-the-snake/video-86263.html",
    "https://www.patagonia.com/stories/harvesting-liberty/video-85876.html",
    "https://www.patagonia.com/stories/hasta-la-raiz/video-98249.html",
    "https://www.patagonia.com/stories/honoring-the-mountains/video-92917.html",
    "https://www.patagonia.com/stories/il-pescatore-completo/video-85862.html",
    "https://www.patagonia.com/stories/lessons-from-jeju/video-86362.html",
    "https://www.patagonia.com/stories/let-them-be-patagonia-kids/video-98679.html",
    "https://www.patagonia.com/stories/life-of-pie/video-79256.html",
    "https://www.patagonia.com/stories/los-plastico/video-86319.html",
    "https://www.patagonia.com/stories/mac-profile/video-86333.html",
    "https://www.patagonia.com/stories/mile-for-mile/video-79894.html",
    "https://www.patagonia.com/stories/mind-over-mountain/video-113649.html",
    "https://www.patagonia.com/stories/misunderstood/video-85775.html",
    "https://www.patagonia.com/stories/mountain-of-storms/video-79735.html",
    "https://www.patagonia.com/stories/nevertown/video-86213.html",
    "https://www.patagonia.com/stories/on-the-brink/video-79616.html",
    "https://www.patagonia.com/stories/planet/activism/corazon-salado/video-138250.html",
    "https://www.patagonia.com/stories/planet/activism/episode-1-the-hunt/video-126188.html",
    "https://www.patagonia.com/stories/planet/activism/episode-2-a-climate-of-optimism/video-126164.html",
    "https://www.patagonia.com/stories/planet/activism/episode-3-dying-to-make-a-living/video-124194.html",
    "https://www.patagonia.com/stories/planet/activism/episode-4-silence-isnt-silent/video-124188.html",
    "https://www.patagonia.com/stories/planet/activism/episode-5-the-art-of-activism/video-126924.html",
    "https://www.patagonia.com/stories/planet/activism/episode-6-we-are-the-water/video-123950.html",
    "https://www.patagonia.com/stories/planet/activism/hot-pink-dolphins/video-138221.html",
    "https://www.patagonia.com/stories/planet/activism/jalpi/video-138630.html",
    "https://www.patagonia.com/stories/planet/activism/laxathjod-a-salmon-nation/video-147771.html",
    "https://www.patagonia.com/stories/planet/activism/newtok/video-116909.html",
    "https://www.patagonia.com/stories/planet/activism/our-acknowledgment/story-91580.html",
    "https://www.patagonia.com/stories/planet/activism/sea-country-malu-lag/video-161359.html",
    "https://www.patagonia.com/stories/planet/activism/the-custodians/video-138444.html",
    "https://www.patagonia.com/stories/planet/activism/this-is-not-a-drill/video-174878.html",
    "https://www.patagonia.com/stories/planet/the-last-observers/video-152684.html",
    "https://www.patagonia.com/stories/planet/the-shitthropocene/video-150905.html",
    "https://www.patagonia.com/stories/raised-from-earth/video-111024.html",
    "https://www.patagonia.com/stories/right-to-roam/video-86247.html",
    "https://www.patagonia.com/stories/rotpunkt-bibliographie/video-93714.html",
    "https://www.patagonia.com/stories/rotpunkt/video-79302.html",
    "https://www.patagonia.com/stories/saving-martha/video-86305.html",
    "https://www.patagonia.com/stories/sea-of-miracles/video-79853.html",
    "https://www.patagonia.com/stories/solving-for-z/video-92486.html",
    "https://www.patagonia.com/stories/sports/climbing/ascend/video-135126.html",
    "https://www.patagonia.com/stories/sports/climbing/cochamo-por-siempre/video-167887.html",
    "https://www.patagonia.com/stories/sports/climbing/connecting-wall/video-118304.html",
    "https://www.patagonia.com/stories/sports/climbing/field-report-dorte-pietron-on-tsaranoro-be-in-madagascar/video-174530.html",
    "https://www.patagonia.com/stories/sports/climbing/field-report-josh-wharton-on-spider-web-wall/video-172997.html",
    "https://www.patagonia.com/stories/sports/climbing/field-report-lor-sabourin-in-northern-arizona/video-173995.html",
    "https://www.patagonia.com/stories/sports/climbing/in-sequence/video-153325.html",
    "https://www.patagonia.com/stories/sports/climbing/jirishanca/video-143693.html",
    "https://www.patagonia.com/stories/sports/climbing/the-scale-of-hope/video-124190.html",
    "https://www.patagonia.com/stories/sports/climbing/thrawn/video-145280.html",
    "https://www.patagonia.com/stories/sports/climbing/what-the-hands-do/video-143221.html",
    "https://www.patagonia.com/stories/sports/fly-fishing/olys-dean/video-174009.html",
    "https://www.patagonia.com/stories/sports/fly-fishing/tom/video-141930.html",
    "https://www.patagonia.com/stories/sports/fly-fishing/tribal-waters/video-122646.html",
    "https://www.patagonia.com/stories/sports/mountain-biking/fire-lines/video-153372.html",
    "https://www.patagonia.com/stories/sports/mountain-biking/monte/video-136145.html",
    "https://www.patagonia.com/stories/sports/mountain-biking/north-shore-betty/video-120998.html",
    "https://www.patagonia.com/stories/sports/mountain-biking/without-a-doubt-inside-the-mind-of-braydon-bringhurst/video-176140.html",
    "https://www.patagonia.com/stories/sports/snow/dig/video-165630.html",
    "https://www.patagonia.com/stories/sports/snow/five-horses-deep/video-133220.html",
    "https://www.patagonia.com/stories/sports/snow/le-moulin-des-artistes/video-168239.html",
    "https://www.patagonia.com/stories/sports/snow/papsura/video-157495.html",
    "https://www.patagonia.com/stories/sports/snow/simple-as-a-turn/video-168356.html",
    "https://www.patagonia.com/stories/sports/snow/the-meaningless-pursuit-of-snow/video-144108.html",
    "https://www.patagonia.com/stories/sports/surfing/foam-dust-25-years-of-fcd/video-130569.html",
    "https://www.patagonia.com/stories/sports/surfing/inflation-point/video-182559.html",
    "https://www.patagonia.com/stories/sports/surfing/the-physics-of-noseriding/video-127934.html",
    "https://www.patagonia.com/stories/sports/surfing/the-yin-yang-of-gerry-lopez/video-121485.html",
    "https://www.patagonia.com/stories/sports/surfing/totoganashi/video-152807.html",
    "https://www.patagonia.com/stories/sports/trail-running/run-to-the-source/video-115711.html",
    "https://www.patagonia.com/stories/sports/trail-running/running-up-for-air/video-146113.html",
    "https://www.patagonia.com/stories/sports/trail-running/seeking-south/video-159803.html",
    "https://www.patagonia.com/stories/stone-locals/video-90763.html",
    "https://www.patagonia.com/stories/takayna/video-79234.html",
    "https://www.patagonia.com/stories/the-fishermans-son/video-79857.html",
    "https://www.patagonia.com/stories/the-last-hill-until-the-next-one/video-79718.html",
    "https://www.patagonia.com/stories/the-northern-sky/video-86189.html",
    "https://www.patagonia.com/stories/the-refuge/video-79851.html",
    "https://www.patagonia.com/stories/the-spring-tide/video-86203.html",
    "https://www.patagonia.com/stories/they-them/video-102573.html",
    "https://www.patagonia.com/stories/treeline/video-79268.html",
    "https://www.patagonia.com/stories/unbroken-ground/video-79849.html",
    "https://www.patagonia.com/stories/uncategorized/chumash-powered-2/video-136219.html",
    "https://www.patagonia.com/stories/uncategorized/range-rider/video-146220.html",
    "https://www.patagonia.com/stories/uncategorized/the-high-life/video-131037.html",
    "https://www.patagonia.com/stories/unfenced/video-91495.html",
    "https://www.patagonia.com/stories/vjosa-forever/video-96798.html",
    "https://www.patagonia.com/stories/voices-for-the-ocean/video-79274.html",
    "https://www.patagonia.com/stories/we-the-power/video-97465.html",
    "https://www.patagonia.com/stories/what-i-fought-for/video-79898.html",
    "https://www.patagonia.com/stories/why-recycled/video-86277.html",
    "https://www.patagonia.com/stories/wolfpack/video-79859.html",
    "https://www.patagonia.com/surfing",
    "https://www.patagonia.com/sustainable-apparel-coalition.html",
    "https://www.patagonia.com/textile-exchange.html",
    "https://www.patagonia.com/voluntary-recall-of-capilene-cool-daily-and-tropic-comfort-upf-products",
    "https://www.patagonia.com/where-we-do-business",
    "https://www.patagonia.com/where-we-do-business/owned-and-operated.html",
    "https://www.patagonia.com/why-plastics",
    "https://www.patagonia.com/why-recycled",
    "https://www.patagonia.com/work-boots",
    "https://www.patagonia.com/working-with-factories-farms-mills",
    "https://www.patagonia.com/workwear.html",
    "https://www.patagonia.com/yulex-natural-rubber-wetsuits.html"
  ]
);

function normalizeUrl(u) {
  if (!u) return '';
  try {
    const x = new URL(u);
    return x.origin + x.pathname.replace(/\/+$/, '');
  } catch (e) {
    return String(u).split(/[?#]/)[0].replace(/\/+$/, '');
  }
}

function getPageUrl(payload, document) {
  const p = payload || {};
  return normalizeUrl(
    (p.params && p.params.originalURL) || p.originalURL || p.url
    || (document && document.location && document.location.href) || '',
  );
}

function findPageCleanup(template, pageUrl) {
  const pc = template && template.pageCleanup;
  if (!pc || !pageUrl) return null;
  const key = Object.keys(pc).find((k) => normalizeUrl(k) === pageUrl);
  return key ? pc[key] : null;
}

function safeQueryAll(root, selector) {
  try {
    return [...root.querySelectorAll(selector)];
  } catch (e) {
    return [];
  }
}

function removeAll(root, selector) {
  safeQueryAll(root, selector).forEach((el) => el.remove());
}

function isTrackingIframe(iframe) {
  const src = (iframe.getAttribute('src') || '').toLowerCase();
  const style = (iframe.getAttribute('style') || '').replace(/\s+/g, '').toLowerCase();
  if (iframe.hasAttribute('hidden')) return true;
  if (iframe.getAttribute('height') === '0' || iframe.getAttribute('width') === '0') return true;
  if (style.includes('display:none') || style.includes('visibility:hidden')
    || style.includes('height:0px') || style.includes('width:0px')) return true;
  if (/adsrvr|doubleclick|facebook\.com\/tr|googletagmanager|analytics|pixel|track|klaviyo|bat\.bing/.test(src)) return true;
  return !iframe.closest('main');
}

export default function transform(hookName, element, payload) {
  const document = element.ownerDocument || element;
  const root = element;
  const template = payload && payload.template;

  if (hookName === 'beforeTransform') {
    const pageUrl = getPageUrl(payload, document);

    // (1) Replay per-page cleanup selectors in order; skip selectors matching none or several elements.
    const pageCleanup = findPageCleanup(template, pageUrl);
    if (Array.isArray(pageCleanup)) {
      pageCleanup.forEach((selector) => {
        const matches = safeQueryAll(root, selector);
        if (matches.length === 1) matches[0].remove();
      });
    }

    // (2) Generic catalog rules outside <main>, only on pages not listed in cleanup.pages.
    if (!CLEANUP_PAGES.has(pageUrl)) {
      CLEANUP_RULES.forEach((rule) => {
        safeQueryAll(root, rule).forEach((el) => {
          if (el.closest('main') || el.querySelector('main')) return;
          el.remove();
        });
      });
    }

    // (3) Brand value-pillar strip (migrated with the footer).
    safeQueryAll(root, 'main > div > div.content-asset, div.fpc-footer > div.content-asset').forEach((el) => {
      const hasIronclad = [...el.querySelectorAll('img')]
        .some((img) => (img.getAttribute('src') || '').includes('ironclad'));
      if (hasIronclad) el.remove();
    });
  }

  if (hookName === 'afterTransform') {
    [
      'patagonia-navigation',
      'header.primary-navigation',
      'footer.footer.dark-theme',
      'div.svg-sprite',
      'div.error-messaging',
      '#js-klaviyo-event',
      '#livesdk__campaign',
      '#fb-root',
      '#dynamic-react-root',
      'div.pwd-detect-check',
      'noscript',
      'link',
      'script',
      'style',
    ].forEach((sel) => removeAll(root, sel));

    // Remaining site header/footer and aside menus outside main content.
    // (header/footer inside main, e.g. header.paw-about__hdr, are authorable section content.)
    safeQueryAll(root, 'header, footer, aside').forEach((el) => {
      if (!el.closest('main')) el.remove();
    });

    // Tracking iframes.
    safeQueryAll(root, 'iframe').forEach((el) => {
      if (isTrackingIframe(el)) el.remove();
    });

    // Skip link, search overlay and tracking pixels (pilot: leaked onto 30 pages).
    [
      'a.skip-to-content-link',
      'modal-video',
      // Story image gallery: the visible caption strip next to the slides duplicates the per-slide
      // captions the carousel-gallery parser already put into the block.
      '.image-gallery-wrapper .image-gallery__captions',
      // Google Maps widget chrome left in the store map container (error panel, keyboard help).
      '.gm-err-container',
      '.gm-style',
      '[class*="search-overlay"]',
      'img[src*="bat.bing.com"]',
      'img[src*="facebook.com/tr"]',
      'img[src*="doubleclick.net"]',
      'img[width="1"][height="1"]',
      // Lazy-load blur-up placeholders: hidden duplicates of the real card/story images.
      'img.ls-blur-up-img',
      // Sticky sub-navigation (breadcrumb, section dropdown, jump links) of article/guide/material pages:
      // site navigation chrome, written out as loose lists above the h1 (review: guide-index, info-page).
      '.navigation-subnav-content',
      '.navigation-subnav-content__menu',
      // PDP chrome: sticky add-to-bag bar, size/colour notification, desktop duplicate of the breadcrumb.
      'header.page-pdp__sticky-header',
      '.notification-container-js',
      '.page-pdp-2-col__breadcrumb-desktop',
      // Help Center (Salesforce community) chrome: loading box, skip link, header/nav/search, footer links.
      '#auraLoadingBox',
      '.auraMsgBox',
      'a.forceSkipLink',
      '.themeHeader',
      '.themeNav',
      'ul.custom-footer-links',
      '.siteforceSpinnerManager',
      '.sf-aria-live',
    ].forEach((sel) => removeAll(root, sel));

    // Inline CSS that a parser copied out as text (store heroes: a style rule block for the nav after the
    // opening hours) — a paragraph made only of CSS rules is never authored copy.
    safeQueryAll(root, 'p').forEach((p) => {
      const t = (p.textContent || '').trim();
      if (/^([.#@a-z][^{}]*\{[^{}]*:[^{}]*\}\s*)+$/i.test(t) && /[.#][\w-]+/.test(t)) p.remove();
    });

    // Body-level chrome outside the page's <main> (video player modal, overlays): keep only <main>.
    const main = root.querySelector(':scope > main');
    if (main) {
      [...root.children].forEach((child) => {
        if (child !== main && !child.contains(main)) child.remove();
      });
    }
  }
}
