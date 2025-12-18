const { chromium } = require('playwright');
const fs = require('fs');

// Haal URL op
const targetUrl = process.argv[2] || 'https://www.apple.com';

(async () => {
    console.log(`🚀 Starten met DIEPE analyse van: ${targetUrl}`);

    // We doen ons voor als een echte Chrome browser (tegen bots)
    const browser = await chromium.launch();
    const context = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36'
    });
    const page = await context.newPage();

    try {
        await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
        // Even wachten op eventuele animaties/popups
        await page.waitForTimeout(2000);
    } catch (e) {
        console.log("⚠️ Let op: site laadde traag, we proberen toch data te pakken.");
    }

    // 1. Screenshot maken (blijft handig)
    console.log("📸 Screenshot maken...");
    await page.screenshot({ path: 'reference-screenshot.png', fullPage: true });

    // 2. Extract Data (Het zware werk)
    console.log("🧠 Design DNA extraheren...");
    const data = await page.evaluate(() => {

        // Hulpfuncties
        const getStyle = (el, prop) => window.getComputedStyle(el).getPropertyValue(prop);

        // Zoek belangrijkste knoppen (a of button met opvallende kleur of 'btn' class)
        const buttons = Array.from(document.querySelectorAll('a, button'))
            .filter(el => {
                const bg = getStyle(el, 'background-color');
                const text = el.innerText.trim();
                // Filter: moet tekst hebben, zichtbaar zijn, en geen transparante achtergrond
                return text.length > 2 && text.length < 30 && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent';
            })
            .map(b => b.innerText)
            .slice(0, 5); // Pak max 5 knoppen

        // Zoek afbeelding beschrijvingen (Alt text)
        const images = Array.from(document.querySelectorAll('img'))
            .filter(img => img.alt && img.width > 100) // Alleen plaatjes met tekst groter dan 100px
            .map(img => img.alt)
            .slice(0, 5);

        // Zoek Social Media links
        const socials = Array.from(document.querySelectorAll('a'))
            .map(a => a.href)
            .filter(href => href.includes('facebook') || href.includes('instagram') || href.includes('linkedin') || href.includes('twitter'))
            .slice(0, 4);

        return {
            metaTitle: document.title,
            metaDesc: document.querySelector('meta[name="description"]')?.content || 'Geen beschrijving gevonden',
            h1: document.querySelector('h1')?.innerText || 'Geen H1',
            h2s: Array.from(document.querySelectorAll('h2')).map(h => h.innerText.trim()).filter(t => t.length > 0).slice(0, 6),
            navLinks: Array.from(document.querySelectorAll('nav a, header a')).map(a => a.innerText.trim()).filter(t => t.length > 0).slice(0, 8),
            fonts: {
                header: getStyle(document.querySelector('h1') || document.body, 'font-family'),
                body: getStyle(document.body, 'font-family')
            },
            colors: {
                background: getStyle(document.body, 'background-color'),
                text: getStyle(document.body, 'color'),
                // Probeer de kleur van de eerste knop te vinden, anders blauw gokken
                accent: buttons.length > 0 ? 'See screenshot (detected button)' : 'Check logo colors'
            },
            ctas: buttons,
            imageContext: images,
            socialLinks: socials
        };
    });

    // 3. Formatteer dit in een "Design Brief" voor de AI
    const aiPrompt = `
  *** DESIGN BRIEF FOR AI REDESIGN ***
  
  1. BRAND IDENTITY
  - Website Name: ${data.metaTitle}
  - Tagline/Description: "${data.metaDesc}"
  - Current Fonts: Header [${data.fonts.header}], Body [${data.fonts.body}]
  - Key Colors: Background [${data.colors.background}], Text [${data.colors.text}]
  
  2. STRUCTURE & NAVIGATION
  - Main Navigation: ${data.navLinks.join(' | ')}
  - Primary Headline (H1): "${data.h1}"
  - Key Sections (H2): ${data.h2s.join(', ')}
  
  3. CONTENT & ACTIONS (Must Keep!)
  - Primary Calls-to-Action (Buttons): ${data.ctas.join(', ')}
  - Social Media to include: ${data.socialLinks.map(l => new URL(l).hostname).join(', ')}
  
  4. VISUAL CONTEXT
  - Imagery Style (based on alt tags): The site currently uses images depicting: "${data.imageContext.join('", "')}"
  
  *** INSTRUCTION ***
  Redesign this page. Keep the Navigation and H1 exactly as listed above.
  Modernize the "Key Sections". Make the "Primary Calls-to-Action" buttons look like premium pills/rounded buttons.
  `;

    console.log('✅ Klaar! De uitgebreide context staat in prompt-data.txt');
    fs.writeFileSync('prompt-data.txt', aiPrompt);

    await browser.close();
})();