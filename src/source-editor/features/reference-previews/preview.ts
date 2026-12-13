/** Presents a hover card without taking focus or modifying the source editor. */

import type {
    ReferencePreviewSurface,
    RenderedArticlePreview,
    RenderedReferencePreview,
    SourceCharacter,
} from '../../app/contracts/reference-previews.ts';
import {
    indexReferenceReuses,
    type ReferencePreviewSource,
    type ReferenceReuse,
} from '../../domain/reference-previews.ts';
import {
    indexWikiLinkTargets,
    type WikiLinkPreviewTarget,
} from '../../domain/wiki-links.ts';
import { interfaceLocale, msg } from '../../i18n/index.ts';
import styles from './preview.css';

const CLASS_NAME = 'kanade-source-editor-hover-preview';
const ARTICLE_CLASS = 'kanade-source-editor-article-preview';
const HOVER_DELAY = 300;
const DISMISS_DELAY = 220;

type PreviewTarget = ReferenceReuse | WikiLinkPreviewTarget;

export function mountHoverPreviews(
    surface: ReferencePreviewSurface,
    render: {
        article: (
            target: WikiLinkPreviewTarget,
        ) => Promise<RenderedArticlePreview | undefined>;
        reference?: (
            source: ReferencePreviewSource,
        ) => Promise<RenderedReferencePreview>;
    },
    isCurrent: () => boolean,
): () => void {
    const { element } = surface;
    const events = new AbortController();
    const options = { signal: events.signal };
    const style = document.createElement('style');
    style.textContent = styles;
    document.head.append(style);
    let reuses: ReferenceReuse[] = [];
    let links: WikiLinkPreviewTarget[] = [];
    let indexedVersion: ReturnType<ReferencePreviewSurface['getVersion']>;
    let hoverTimer: number | undefined;
    let dismissTimer: number | undefined;
    let active: { card: HTMLElement; target: PreviewTarget } | undefined;

    function closeCard(): void {
        window.clearTimeout(dismissTimer);
        dismissTimer = undefined;
        active?.card.remove();
        active = undefined;
    }

    function dismiss(): void {
        window.clearTimeout(hoverTimer);
        closeCard();
    }

    function scheduleDismiss(): void {
        if (active && !active.card.isConnected) closeCard();
        else if (active && dismissTimer === undefined) {
            dismissTimer = window.setTimeout(closeCard, DISMISS_DELAY);
        }
    }

    function keepOpen(): void {
        window.clearTimeout(hoverTimer);
        window.clearTimeout(dismissTimer);
        dismissTimer = undefined;
    }

    function targetAt(x: number, y: number) {
        const version = surface.getVersion();
        if (indexedVersion !== version) {
            indexedVersion = version;
            const source = surface.read();
            reuses = render.reference ? indexReferenceReuses(source) : [];
            links = indexWikiLinkTargets(source);
        }
        if (reuses.length === 0 && links.length === 0) return;
        const character = surface.hitTest(x, y);
        if (!character) return;
        const matches = ({ start, end }: PreviewTarget) =>
            character.offset >= start && character.offset < end;
        const target = reuses.find(matches) ?? links.findLast(matches);
        if (target) return { target, rect: character.rect, version };
    }

    function isActive(
        card: HTMLElement,
        version: ReturnType<ReferencePreviewSurface['getVersion']>,
    ): boolean {
        if (active?.card !== card) return false;
        if (
            element.isConnected &&
            isCurrent() &&
            surface.getVersion() === version
        )
            return true;
        closeCard();
        return false;
    }

    async function show(x: number, y: number): Promise<void> {
        if (!element.isConnected || !isCurrent()) return;
        const hit = targetAt(x, y);
        if (!hit) return;
        closeCard();
        const { target, rect, version } = hit;
        const card = document.createElement('aside');
        const heading = document.createElement('div');
        heading.className = `${CLASS_NAME}__heading`;
        const body = document.createElement('div');
        body.className = `${CLASS_NAME}__body`;
        card.append(heading, body);
        card.addEventListener('pointerenter', keepOpen);
        card.addEventListener('pointerleave', scheduleDismiss);
        active = { card, target };
        if ('title' in target) {
            const preview = await render
                .article(target)
                .catch(() => undefined);
            if (!isActive(card, version)) return;
            if (!preview) {
                closeCard();
                return;
            }
            card.classList.add(CLASS_NAME, ARTICLE_CLASS);
            card.lang = preview.language ?? interfaceLocale;
            card.dir = preview.direction ?? 'auto';
            card.setAttribute('aria-label', preview.title);
            populateArticlePreview(preview, heading, body);
            document.body.append(card);
            placeCard(card, rect);
            return;
        }
        card.classList.add(
            CLASS_NAME,
            'kanade-source-editor-reference-preview',
        );
        card.lang = interfaceLocale;
        heading.textContent = msg('referencePreview.type.reference');
        card.setAttribute('aria-label', heading.textContent);
        const source = target.source;
        body.textContent = msg(
            source ? 'referencePreview.loading' : 'referencePreview.missing',
        );
        document.body.append(card);
        placeCard(card, rect);
        if (!source || !render.reference) return;

        let preview: RenderedReferencePreview | undefined;
        try {
            preview = await render.reference(source);
        } catch {
            // Keep the draft citation readable when the wiki parser is unavailable.
        }
        if (!isActive(card, version)) return;
        if (preview) {
            heading.textContent = msg(`referencePreview.type.${preview.kind}`);
            card.setAttribute('aria-label', heading.textContent);
            body.replaceChildren(preview.content.cloneNode(true));
            if (preview.details?.hasChildNodes()) {
                const details = document.createElement('div');
                details.className = `${CLASS_NAME}__details`;
                details.append(preview.details.cloneNode(true));
                body.append(details);
            }
        } else {
            const raw = document.createElement('pre');
            raw.textContent = [source.wikitext, source.details]
                .filter(Boolean)
                .join('\n');
            body.replaceChildren(msg('referencePreview.failed'), raw);
        }
    }

    function onMove(event: PointerEvent): void {
        if (event.pointerType === 'touch') return;
        if (event.buttons) {
            dismiss();
            return;
        }
        window.clearTimeout(hoverTimer);
        const { clientX, clientY } = event;
        if (active) {
            if (targetAt(clientX, clientY)?.target === active.target) {
                keepOpen();
                return;
            }
            scheduleDismiss();
        }
        hoverTimer = window.setTimeout(
            () => void show(clientX, clientY),
            HOVER_DELAY,
        );
    }

    element.addEventListener('pointermove', onMove, options);
    element.addEventListener(
        'pointerleave',
        () => {
            window.clearTimeout(hoverTimer);
            scheduleDismiss();
        },
        options,
    );
    element.addEventListener('input', dismiss, options);
    element.addEventListener('compositionstart', dismiss, options);
    window.addEventListener(
        'keydown',
        (event) => {
            if (event.key === 'Escape') dismiss();
        },
        { ...options, capture: true },
    );
    window.addEventListener(
        'pointerdown',
        (event) => {
            if (
                !(event.target instanceof Node) ||
                !active?.card.contains(event.target)
            )
                dismiss();
        },
        { ...options, capture: true },
    );
    window.addEventListener(
        'scroll',
        (event) => {
            if (
                event.target === window ||
                (event.target instanceof Node &&
                    event.target.contains(element))
            )
                dismiss();
        },
        { ...options, capture: true },
    );
    window.addEventListener('resize', dismiss, options);
    window.addEventListener('pagehide', dismiss, options);
    const unobserve = surface.observeEdits?.(dismiss);
    return () => {
        events.abort();
        unobserve?.();
        dismiss();
        style.remove();
    };
}

function populateArticlePreview(
    preview: RenderedArticlePreview,
    heading: HTMLElement,
    body: HTMLElement,
): void {
    const link = document.createElement('a');
    link.textContent = preview.title;
    link.href = preview.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    heading.append(link);
    if (preview.thumbnail) {
        const image = document.createElement('img');
        image.className = `${ARTICLE_CLASS}__thumbnail`;
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        image.addEventListener('error', () => image.remove(), { once: true });
        image.src = preview.thumbnail;
        body.append(image);
    }
    const extract = document.createElement('p');
    extract.textContent = preview.extract;
    body.append(extract);
}

function placeCard(card: HTMLElement, rect: SourceCharacter['rect']): void {
    const gutter = 8;
    const gap = 5;
    const { clientWidth, clientHeight } = document.documentElement;
    const above = rect.top - gutter - gap;
    const below = clientHeight - rect.bottom - gutter - gap;
    const openBelow = below >= 240 || below >= above;
    card.style.maxBlockSize = `min(20rem, ${Math.max(0, openBelow ? below : above)}px)`;
    if (openBelow) card.style.top = `${rect.bottom + gap}px`;
    else card.style.bottom = `${clientHeight - rect.top + gap}px`;
    const width = card.offsetWidth;
    const edge =
        getComputedStyle(card).direction === 'rtl'
            ? rect.right - width
            : rect.left;
    card.style.left = `${Math.max(gutter, Math.min(edge, clientWidth - width - gutter))}px`;
}
