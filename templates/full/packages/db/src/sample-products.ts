import { sql } from "drizzle-orm"
import { db } from "./client"
import { product, productText } from "./schema/product"

/**
 * Invented products to try the search on (`pnpm --filter @workspace/db seed-products`, and the demo site's reset).
 * Safe to run again: it updates the same rows.
 */
type Words = [name: string, description: string | null]

const english: Record<string, Words> = {
  "CHG-20W": ["USB-C wall charger 20W", "Fast charging for phones and tablets."],
  "CHG-QI": ["Wireless charging pad", "Set your phone down and it charges."],
  "CBL-C2M": ["USB-C cable 2 m", "Braided cable for charging and data."],
  "AUD-HP1": ["Wireless headphones", "Over-ear Bluetooth headphones with noise cancelling."],
  "AUD-SPK": ["Bluetooth speaker", "Pocket size and splash resistant."],
  "KEY-MEC": ["Mechanical keyboard", "Switches you can change without tools."],
  "MOU-WL1": ["Wireless mouse", "Quiet clicks and a battery that lasts months."],
  "STD-LAP": ["Laptop stand", "Folding aluminium stand."],
  "CAS-PHN": ["Phone case", "Slim and clear."],
  "PRT-SCR": ["Screen protector", null],
  "ADP-TRV": ["Travel adapter", "One plug for many countries, in a hard case."],
  "PWR-10K": ["Power bank 10000 mAh", "Fills a phone about twice."],
  "CAM-HD1": ["Webcam 1080p", "With a built-in microphone."],
  "LMP-DSK": ["Desk lamp", "Warm and cool light, with a USB port."],
  "MEM-128": ["Memory card 128 GB", "For cameras and phones."],
  "ADP-HDM": ["HDMI adapter", "Connects a laptop to a screen."],
}

// @feature i18n
const arabic: Record<string, Words> = {
  "CHG-20W": ["شاحن جداري USB-C بقوة 20 واط", "شحن سريع للهواتف والأجهزة اللوحية."],
  "CHG-QI": ["لوح شحن لاسلكي", "ضع هاتفك عليه ليشحن."],
  "CBL-C2M": ["كابل USB-C بطول مترين", "كابل مجدول للشحن ونقل البيانات."],
  "AUD-HP1": ["سماعات لاسلكية", "سماعات رأس بلوتوث مع عزل الضوضاء."],
  "AUD-SPK": ["مكبر صوت بلوتوث", "بحجم الجيب ومقاوم للرذاذ."],
  "KEY-MEC": ["لوحة مفاتيح ميكانيكية", "مفاتيح تبدّلها بدون أدوات."],
  "MOU-WL1": ["فأرة لاسلكية", "نقرات هادئة وبطارية تدوم شهوراً."],
  "STD-LAP": ["حامل حاسوب محمول", "حامل ألمنيوم قابل للطي."],
  "CAS-PHN": ["غطاء هاتف", "رفيع وشفاف."],
  "PRT-SCR": ["واقي شاشة", null],
  "ADP-TRV": ["محول سفر", "قابس واحد لبلدان كثيرة."],
  "PWR-10K": ["شاحن متنقل 10000", "يشحن الهاتف مرتين تقريباً."],
  "CAM-HD1": ["كاميرا ويب 1080", "مع ميكروفون مدمج."],
  "LMP-DSK": ["مصباح مكتب", "ضوء دافئ وبارد مع منفذ USB."],
  "MEM-128": ["بطاقة ذاكرة 128", "للكاميرات والهواتف."],
  "ADP-HDM": ["محول HDMI", "يوصل الحاسوب بالشاشة."],
}
const turkish: Record<string, Words> = {
  "CHG-20W": ["USB-C duvar şarj cihazı 20W", "Telefon ve tabletler için hızlı şarj."],
  "CHG-QI": ["Kablosuz şarj pedi", "Telefonunuzu üzerine koyun, şarj olsun."],
  "CBL-C2M": ["USB-C kablo 2 m", "Şarj ve veri için örgülü kablo."],
  "AUD-HP1": ["Kablosuz kulaklık", "Gürültü engelleme özellikli kulak üstü Bluetooth kulaklık."],
  "AUD-SPK": ["Bluetooth hoparlör", "Cep boyutunda ve sıçramaya dayanıklı."],
  "KEY-MEC": ["Mekanik klavye", "Tuşlarını araç olmadan değiştirebilirsiniz."],
  "MOU-WL1": ["Kablosuz fare", "Sessiz tıklamalar ve aylarca dayanan pil."],
  "STD-LAP": ["Dizüstü bilgisayar standı", "Katlanabilir alüminyum stand."],
  "CAS-PHN": ["Telefon kılıfı", "İnce ve şeffaf."],
  "PRT-SCR": ["Ekran koruyucu", null],
  "ADP-TRV": ["Seyahat adaptörü", "Birçok ülke için tek fiş, sert bir kutuda."],
  "PWR-10K": ["Powerbank 10000 mAh", "Bir telefonu yaklaşık iki kez doldurur."],
  "CAM-HD1": ["Web kamerası 1080p", "Dahili mikrofonlu."],
  "LMP-DSK": ["Masa lambası", "Sıcak ve soğuk ışık, USB girişli."],
  "MEM-128": ["Hafıza kartı 128 GB", "Kameralar ve telefonlar için."],
  "ADP-HDM": ["HDMI adaptörü", "Dizüstü bilgisayarı ekrana bağlar."],
}
// @end

const languages: [locale: string, words: Record<string, Words>][] = [
  ["en", english],
  // @feature i18n
  ["ar", arabic],
  ["tr", turkish],
  // @end
]

/** Puts the sample products in the database. Returns how many there are. */
export async function seedProducts() {
  const products = await db
    .insert(product)
    .values(Object.keys(english).map((code) => ({ code })))
    // "update" a row to its own value, so that rows already there are returned too
    .onConflictDoUpdate({ target: product.code, set: { code: sql`excluded.code` } })
    .returning()
  await db
    .insert(productText)
    .values(
      languages.flatMap(([locale, words]) =>
        products.flatMap(({ id, code }) => {
          const text = words[code]
          return text ? [{ productId: id, locale, name: text[0], description: text[1] }] : []
        })
      )
    )
    .onConflictDoUpdate({
      target: [productText.productId, productText.locale],
      set: { name: sql`excluded.name`, description: sql`excluded.description` },
    })
  return products.length
}
