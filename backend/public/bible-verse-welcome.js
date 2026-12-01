(function () {
  const SETTINGS_API = '/api/welcome-message-settings';
  const SHOWN_KEY = 'doubley_bible_verse_shown';
  const WELCOME_CACHE_KEY = 'doubley_welcome_message';

  const FLAG_BR_SVG = `
    <svg class="ssd-lang-flag" viewBox="0 0 22 15" aria-hidden="true">
      <rect width="22" height="15" fill="#009c3b"/>
      <polygon points="11,1.5 20,7.5 11,13.5 2,7.5" fill="#ffdf00"/>
      <circle cx="11" cy="7.5" r="3.2" fill="#002776"/>
    </svg>`;

  const FLAG_EN_SVG = `
    <svg class="ssd-lang-flag" viewBox="0 0 22 15" aria-hidden="true">
      <rect width="22" height="15" fill="#012169"/>
      <path d="M0,0 L22,15 M22,0 L0,15" stroke="#fff" stroke-width="3"/>
      <path d="M0,0 L22,15 M22,0 L0,15" stroke="#c8102e" stroke-width="1.5"/>
      <path d="M11,0 V15 M0,7.5 H22" stroke="#fff" stroke-width="5"/>
      <path d="M11,0 V15 M0,7.5 H22" stroke="#c8102e" stroke-width="2.5"/>
    </svg>`;

  const VERSES = [
    {
      en: { text: 'I can do all things through Christ which strengtheneth me.', ref: 'Philippians 4:13' },
      pt: { text: 'Posso todas as coisas naquele que me fortalece.', ref: 'Filipenses 4:13' }
    },
    {
      en: { text: 'The Lord is my shepherd; I shall not want.', ref: 'Psalm 23:1' },
      pt: { text: 'O Senhor é o meu pastor; nada me faltará.', ref: 'Salmo 23:1' }
    },
    {
      en: { text: 'Trust in the Lord with all thine heart; and lean not unto thine own understanding.', ref: 'Proverbs 3:5' },
      pt: { text: 'Confia no Senhor de todo o teu coração e não te estribes no teu próprio entendimento.', ref: 'Provérbios 3:5' }
    },
    {
      en: {
        text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
        ref: 'John 3:16'
      },
      pt: {
        text: 'Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito, para que todo aquele que nele crê não pereça, mas tenha a vida eterna.',
        ref: 'João 3:16'
      }
    },
    {
      en: {
        text: 'Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the Lord thy God is with thee whithersoever thou goest.',
        ref: 'Joshua 1:9'
      },
      pt: {
        text: 'Não to mandei eu? Esforça-te, e tem bom ânimo; não te assustes, nem te atemorizes; porque o Senhor, teu Deus, é contigo, por onde quer que andares.',
        ref: 'Josué 1:9'
      }
    },
    {
      en: { text: 'Casting all your care upon him; for he careth for you.', ref: '1 Peter 5:7' },
      pt: { text: 'Lançando sobre ele toda a vossa ansiedade, porque ele tem cuidado de vós.', ref: '1 Pedro 5:7' }
    },
    {
      en: {
        text: 'The Lord is my light and my salvation; whom shall I fear? the Lord is the strength of my life; of whom shall I be afraid?',
        ref: 'Psalm 27:1'
      },
      pt: {
        text: 'O Senhor é a minha luz e a minha salvação; a quem temerei? O Senhor é a força da minha vida; de quem me recearei?',
        ref: 'Salmo 27:1'
      }
    },
    {
      en: {
        text: 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.',
        ref: 'Romans 8:28'
      },
      pt: {
        text: 'E sabemos que todas as coisas contribuem juntamente para o bem daqueles que amam a Deus, daqueles que são chamados segundo o seu propósito.',
        ref: 'Romanos 8:28'
      }
    },
    {
      en: { text: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.', ref: 'Matthew 11:28' },
      pt: { text: 'Vinde a mim, todos os que estais cansados e oprimidos, e eu vos aliviarei.', ref: 'Mateus 11:28' }
    },
    {
      en: { text: 'This is the day which the Lord hath made; we will rejoice and be glad in it.', ref: 'Psalm 118:24' },
      pt: { text: 'Este é o dia que o Senhor fez; regozijemo-nos e alegremo-nos nele.', ref: 'Salmo 118:24' }
    },
    {
      en: {
        text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness.',
        ref: 'Isaiah 41:10'
      },
      pt: {
        text: 'Não temas, porque eu sou contigo; não te assombres, porque eu sou o teu Deus; eu te fortaleço, e te ajudo, e te sustento com a destra da minha justiça.',
        ref: 'Isaías 41:10'
      }
    },
    {
      en: { text: 'Thy word is a lamp unto my feet, and a light unto my path.', ref: 'Psalm 119:105' },
      pt: { text: 'Lâmpada para os meus pés é a tua palavra e luz para o meu caminho.', ref: 'Salmo 119:105' }
    },
    {
      en: { text: 'In all thy ways acknowledge him, and he shall direct thy paths.', ref: 'Proverbs 3:6' },
      pt: { text: 'Reconhece-o em todos os teus caminhos, e ele endireitará as tuas veredas.', ref: 'Provérbios 3:6' }
    },
    {
      en: { text: 'Jesus said unto him, If thou canst believe, all things are possible to him that believeth.', ref: 'Mark 9:23' },
      pt: { text: 'E Jesus disse-lhe: Se tu podes crer, tudo é possível ao que crê.', ref: 'Marcos 9:23' }
    },
    {
      en: {
        text: 'Then he said unto them, Go your way, eat the fat, and drink the sweet, and send portions unto them for whom nothing is prepared: for this day is holy unto our Lord: neither be ye sorry; for the joy of the Lord is your strength.',
        ref: 'Nehemiah 8:10'
      },
      pt: {
        text: 'Disse-lhes mais: Ide, comei as gorduras, e bebei as doçuras, e enviai porções aos que não têm nada preparado para si; porque este dia é consagrado ao nosso Senhor; portanto não vos entristeçais, porque a alegria do Senhor é a vossa força.',
        ref: 'Neemias 8:10'
      }
    },
    {
      en: { text: 'Commit thy works unto the Lord, and thy thoughts shall be established.', ref: 'Proverbs 16:3' },
      pt: { text: 'Confia ao Senhor as tuas obras, e teus pensamentos serão estabelecidos.', ref: 'Provérbios 16:3' }
    },
    {
      en: { text: 'Blessed is the man that trusteth in the Lord, and whose hope the Lord is.', ref: 'Jeremiah 17:7' },
      pt: { text: 'Bendito o homem que confia no Senhor, e cuja esperança é o Senhor.', ref: 'Jeremias 17:7' }
    },
    {
      en: { text: 'Let not your heart be troubled: ye believe in God, believe also in me.', ref: 'John 14:1' },
      pt: { text: 'Não se turbe o vosso coração; credes em Deus, crede também em mim.', ref: 'João 14:1' }
    },
    {
      en: {
        text: 'And he said unto me, My grace is sufficient for thee: for my strength is made perfect in weakness. Most gladly therefore will I rather glory in my infirmities, that the power of Christ may rest upon me.',
        ref: '2 Corinthians 12:9'
      },
      pt: {
        text: 'E disse-me: A minha graça te basta, porque o meu poder se aperfeiçoa na fraqueza. De boa vontade, pois, me gloriarei nas minhas fraquezas, para que em mim habite o poder de Cristo.',
        ref: '2 Coríntios 12:9'
      }
    },
    {
      en: {
        text: 'But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.',
        ref: 'Matthew 6:33'
      },
      pt: {
        text: 'Mas buscai primeiro o reino de Deus, e a sua justiça, e todas estas coisas vos serão acrescentadas.',
        ref: 'Mateus 6:33'
      }
    }
  ];

  let activeVerse = null;
  let activeLang = 'en';

  function readLang() {
    const fromSsd = window.DoubleYScreenDisplay?.getLang?.()
      || window.DoubleYScreenDisplay?.getLanguage?.();
    if (fromSsd === 'pt' || fromSsd === 'en') return fromSsd;
    try {
      const stored = window.sessionStorage.getItem('doubley_screen_display_lang')
        || window.localStorage.getItem('doubley-site-lang');
      if (stored === 'pt' || stored === 'en') return stored;
    } catch {
      /* ignore */
    }
    return 'en';
  }

  function alreadyShown() {
    try {
      return window.sessionStorage.getItem(SHOWN_KEY) === '1';
    } catch {
      return false;
    }
  }

  function markShown() {
    try {
      window.sessionStorage.setItem(SHOWN_KEY, '1');
    } catch {
      /* ignore */
    }
  }

  function pickVerse() {
    const index = Math.floor(Math.random() * VERSES.length);
    return VERSES[index] || VERSES[0];
  }

  function readCachedShowFlag() {
    try {
      const raw = window.sessionStorage.getItem(WELCOME_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      if (typeof parsed.showBibleVerse === 'boolean') return parsed.showBibleVerse;
      return null;
    } catch {
      return null;
    }
  }

  function writeCachedShowFlag(showBibleVerse, existing) {
    try {
      const base = existing && typeof existing === 'object' ? existing : {};
      window.sessionStorage.setItem(WELCOME_CACHE_KEY, JSON.stringify({
        moduleTitle: base.moduleTitle || 'Warehouse and Control Module',
        moduleSubtitle: base.moduleSubtitle || 'Manage products, locations, movements and warehouse operations.',
        showBibleVerse: Boolean(showBibleVerse)
      }));
    } catch {
      /* ignore */
    }
  }

  async function shouldShow() {
    const cached = readCachedShowFlag();
    if (cached === true) return true;
    if (cached === false) return false;

    const response = await fetch(SETTINGS_API, { credentials: 'same-origin' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success || !result.data) return false;
    const enabled = Boolean(result.data.showBibleVerse);
    writeCachedShowFlag(enabled, result.data);
    return enabled;
  }

  function renderContent(root) {
    if (!root || !activeVerse) return;
    const pack = activeVerse[activeLang] || activeVerse.en || {};
    const quoteEl = root.querySelector('[data-verse-text]');
    const refEl = root.querySelector('[data-verse-ref]');
    const titleEl = root.querySelector('[data-verse-title]');
    const fullText = String(pack.text || '').trim();
    const fullRef = String(pack.ref || '').trim();
    if (titleEl) titleEl.textContent = activeLang === 'pt' ? 'Versículo do dia' : 'Verse of the day';
    if (quoteEl) {
      quoteEl.textContent = fullText ? `“${fullText}”` : '';
      quoteEl.setAttribute('title', fullText);
    }
    if (refEl) refEl.textContent = fullRef;
    root.querySelectorAll('[data-lang]').forEach((btn) => {
      const on = btn.getAttribute('data-lang') === activeLang;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function closeModal() {
    document.getElementById('doubleYBibleVerseOverlay')?.remove();
    document.body.classList.remove('bible-verse-open');
  }

  function openModal(verse) {
    closeModal();
    activeVerse = verse;
    activeLang = readLang();

    const overlay = document.createElement('div');
    overlay.id = 'doubleYBibleVerseOverlay';
    overlay.className = 'bible-verse-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'bibleVerseTitle');
    overlay.innerHTML = `
      <div class="bible-verse-modal">
        <div class="bible-verse-top">
          <div class="bible-verse-brand">
            <img src="DoubleYnew.png" alt="">
            <span>Double-Y IT System</span>
          </div>
          <div class="ssd-lang-switch bible-verse-lang" role="group" aria-label="Language">
            <button type="button" class="ssd-lang-btn" data-lang="pt" aria-label="Português" title="Português">${FLAG_BR_SVG}</button>
            <button type="button" class="ssd-lang-btn" data-lang="en" aria-label="English" title="English">${FLAG_EN_SVG}</button>
          </div>
        </div>
        <div class="bible-verse-body">
          <p class="bible-verse-kicker" id="bibleVerseTitle" data-verse-title>Verse of the day</p>
          <blockquote class="bible-verse-quote" data-verse-text></blockquote>
          <cite class="bible-verse-ref" data-verse-ref></cite>
        </div>
        <div class="bible-verse-actions">
          <button type="button" class="btn btn-primary" id="bibleVerseContinueBtn">OK</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    document.body.classList.add('bible-verse-open');
    renderContent(overlay);

    overlay.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeLang = btn.getAttribute('data-lang') === 'pt' ? 'pt' : 'en';
        if (window.DoubleYScreenDisplay?.setLang) {
          window.DoubleYScreenDisplay.setLang(activeLang);
        } else if (window.DoubleYScreenDisplay?.setLanguage) {
          window.DoubleYScreenDisplay.setLanguage(activeLang);
        }
        renderContent(overlay);
      });
    });

    overlay.querySelector('#bibleVerseContinueBtn')?.addEventListener('click', () => {
      markShown();
      closeModal();
    });

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        markShown();
        closeModal();
      }
    });

    window.setTimeout(() => overlay.querySelector('#bibleVerseContinueBtn')?.focus(), 40);
  }

  async function show() {
    if (alreadyShown()) return false;
    const enabled = await shouldShow();
    if (!enabled) {
      markShown();
      return false;
    }
    openModal(pickVerse());
    return true;
  }

  window.DoubleYBibleVerseWelcome = {
    show,
    pickVerse,
    VERSES
  };
})();
