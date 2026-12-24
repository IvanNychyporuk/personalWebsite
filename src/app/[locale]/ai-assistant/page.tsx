import type { Locale } from "@/lib/i18n";
import { isLocale } from "@/lib/i18n";
import { getDictionary } from "@/lib/dictionaries";
import Link from "next/link";
import styles from "./aiAssistant.module.css";

// Set to false to bring the chatbot back.
const ASSISTANT_PAUSED = true;

export default async function AiAssistantPage({
  params,
}: {
  params: Promise<{ locale: string }> | { locale: string };
}) {
  const resolved = await Promise.resolve(params);
  const locale = resolved.locale;
  if (!isLocale(locale)) return null;
  const dict = await getDictionary(locale as Locale);

  return (
    <main className={styles.wrap}>
      <div className="container">
        <p className="kicker">{dict.nav.aiAssistant}</p>
        {ASSISTANT_PAUSED ? (
          <div className={styles.placeholder}>
            <p className={styles.placeholderTitle}>
              {dict.aiAssistant.placeholderTitle}
            </p>
            <p className={styles.placeholderBody}>
              {dict.aiAssistant.placeholderBody}
            </p>
            <Link
              href={`/${locale}/contact`}
              className={`button buttonPrimary ${styles.placeholderCta}`}
            >
              {dict.aiAssistant.placeholderCta}
            </Link>
          </div>
        ) : (
          <>
            <p className={styles.lead}>{dict.aiAssistant.lead}</p>
            <div className={styles.frame}>
              <iframe
                src={`/chatbot/index.html?lang=${locale}`}
                className={styles.iframe}
                title="AI Assistant"
                allow="autoplay"
              />
            </div>
          </>
        )}
      </div>
    </main>
  );
}
