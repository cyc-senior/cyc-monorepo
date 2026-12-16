import {
  IconSet,
  Platform,
  UiLibrary,
} from '../../../../generated/prisma/client'
import { ICON_CONCEPTS, ICON_SETS, IconConcept } from '../icons/icon-sets'
import { ExtraColor } from '../ui-kits/brand'
import {
  applyUiKit,
  BrandColors,
  ColorToken,
  colorTokens,
  KitFonts,
} from '../ui-kits'

export interface PreviewInput {
  project: { name: string; clientOrProduct: string; platforms: Platform[] }
  designSystem: UiLibrary
  colors: BrandColors
  extraColors: ExtraColor[]
  fonts: KitFonts
  iconSet: IconSet
  /** Contrast normal text needs: 4.5 (AA) or 7 (AAA). */
  minContrast: number
}

export interface DesignSystemPreview {
  /** A static, script-free document: render it in a sandboxed iframe. */
  html: string
  tokens: ColorToken[]
}

type Status = 'success' | 'warning' | 'error' | 'info'
type ButtonKind = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'
type BadgeKind = 'primary' | 'accent' | Status

/** The markup of each component the bento uses, in one design system. */
interface Markup {
  card(title: string, description: string, body: string): string
  button(kind: ButtonKind, size: Size, label: string, icon?: string): string
  iconButton(label: string, icon: string): string
  badge(kind: BadgeKind, label: string): string
  alert(status: Status, icon: string, title: string, text: string): string
  input(id: string, label: string, type: string, value: string): string
  select(id: string, label: string, options: string[]): string
  textarea(id: string, label: string, value: string): string
  checkbox(label: string, checked: boolean): string
  radio(name: string, label: string, checked: boolean): string
  toggle(label: string, on: boolean): string
  choices(label: string, name: string, options: string[]): string
  tabs(labels: string[]): string
  table(head: string[], rows: string[][]): string
  avatar(initials: string): string
  progress(label: string, percent: number): string
  loading(): string
  dialog(title: string, text: string, actions: string): string
  extras(): string
  mobile(app: string, items: Array<{ icon: string; label: string }>): string
}

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ] as string,
  )

const icon = (name: string) => `<i data-icon="${name}"></i>`

const shadcn: Markup = {
  card: (title, description, body) =>
    `<div data-slot="card"><div data-slot="card-header"><h3 data-slot="card-title">${title}</h3><p data-slot="card-description">${description}</p></div><div data-slot="card-content">${body}</div></div>`,
  button: (kind, size, label, name) => {
    const variant = {
      primary: 'default',
      secondary: 'brand-secondary',
      outline: 'outline',
      ghost: 'ghost',
      danger: 'destructive',
    }[kind]

    return `<button type="button" data-slot="button" data-variant="${variant}" data-size="${size === 'md' ? 'default' : size}">${name ? icon(name) : ''}${label}</button>`
  },
  iconButton: (label, name) =>
    `<button type="button" data-slot="button" data-variant="outline" data-size="icon" aria-label="${label}">${icon(name)}</button>`,
  badge: (kind, label) => {
    const variants: Record<string, string> = {
      primary: 'default',
      error: 'destructive',
    }

    return `<span data-slot="badge" data-variant="${variants[kind] ?? kind}">${label}</span>`
  },
  alert: (status, name, title, text) =>
    `<div role="alert" data-slot="alert" data-variant="${status === 'error' ? 'destructive' : status}">${icon(name)}<div data-slot="alert-title">${title}</div><div data-slot="alert-description">${text}</div></div>`,
  input: (id, label, type, value) =>
    `<div data-slot="form-item"><label data-slot="label" for="${id}">${label}</label><input data-slot="input" id="${id}" type="${type}" value="${value}"></div>`,
  select: (id, label, options) =>
    `<div data-slot="form-item"><label data-slot="label" for="${id}">${label}</label><select data-slot="select" id="${id}">${options.map((o) => `<option>${o}</option>`).join('')}</select></div>`,
  textarea: (id, label, value) =>
    `<div data-slot="form-item"><label data-slot="label" for="${id}">${label}</label><textarea data-slot="textarea" id="${id}">${value}</textarea></div>`,
  checkbox: (label, checked) =>
    `<label data-slot="label"><input type="checkbox" data-slot="checkbox"${checked ? ' checked' : ''}> ${label}</label>`,
  radio: (name, label, checked) =>
    `<label data-slot="label"><input type="radio" data-slot="radio-group-item" name="${name}"${checked ? ' checked' : ''}> ${label}</label>`,
  toggle: (label, on) =>
    `<div class="row between"><span class="small">${label}</span><button type="button" role="switch" aria-checked="${on}" aria-label="${label}" data-slot="switch" data-state="${on ? 'checked' : 'unchecked'}"><span data-slot="switch-thumb"></span></button></div>`,
  choices: (label, name, options) =>
    `<div role="radiogroup" aria-label="${label}" data-slot="toggle-group">${options.map((o, i) => `<label data-slot="toggle-group-item"${i === 0 ? ' data-state="on"' : ''}><input type="radio" class="sr-only" data-slot="radio-group-item" name="${name}"${i === 0 ? ' checked' : ''}> ${o}</label>`).join('')}</div>`,
  tabs: (labels) =>
    `<div data-slot="tabs"><div role="tablist" data-slot="tabs-list">${labels.map((l, i) => `<button type="button" role="tab" data-slot="tabs-trigger" aria-selected="${i === 0}"${i === 0 ? ' data-state="active"' : ''}>${l}</button>`).join('')}</div></div>`,
  table: (head, rows) =>
    `<div data-slot="table-container"><table data-slot="table"><thead data-slot="table-header"><tr data-slot="table-row">${head.map((h) => `<th data-slot="table-head">${h}</th>`).join('')}</tr></thead><tbody data-slot="table-body">${rows.map((row) => `<tr data-slot="table-row">${row.map((cell) => `<td data-slot="table-cell">${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
  avatar: (initials) =>
    `<span data-slot="avatar"><span data-slot="avatar-fallback">${initials}</span></span>`,
  progress: (label, percent) =>
    `<div class="stack tight"><div class="row between small"><span>${label}</span><span>${percent}%</span></div><div data-slot="progress"><div data-slot="progress-indicator" style="width:${percent}%"></div></div></div>`,
  loading: () =>
    `<div class="stack tight" aria-hidden="true"><div data-slot="skeleton" style="height:12px;width:90%"></div><div data-slot="skeleton" style="height:12px;width:70%"></div><div data-slot="skeleton" style="height:12px;width:80%"></div></div>`,
  dialog: (title, text, actions) =>
    `<div data-slot="dialog-content"><div data-slot="dialog-header"><h3 data-slot="dialog-title">${title}</h3><p data-slot="dialog-description">${text}</p></div><div data-slot="dialog-footer">${actions}</div></div>`,
  extras: () => '',
  mobile: (app, items) =>
    `<div class="phone"><div class="phone-bar"><strong>${app}</strong></div><div class="phone-body">${shadcn.loading()}</div><div data-slot="tabs" class="phone-nav"><div role="tablist" data-slot="tabs-list">${items.map((item, i) => `<button type="button" role="tab" data-slot="tabs-trigger" aria-selected="${i === 0}"${i === 0 ? ' data-state="active"' : ''}>${icon(item.icon)}${item.label}</button>`).join('')}</div></div></div>`,
}

const muiButton = (classes: string, label: string, name?: string) =>
  `<button type="button" class="MuiButton-root ${classes}">${name ? icon(name) : ''}${label}</button>`

const capital = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1)

const mui: Markup = {
  card: (title, description, body) =>
    `<div class="MuiPaper-root MuiCard-root"><div class="MuiCardHeader-root"><div class="MuiCardHeader-content"><h3 class="MuiCardHeader-title">${title}</h3><p class="MuiCardHeader-subheader">${description}</p></div></div><div class="MuiCardContent-root">${body}</div></div>`,
  button: (kind, size, label, name) => {
    const variant = {
      primary: 'MuiButton-contained',
      secondary: 'MuiButton-contained MuiButton-colorSecondary',
      outline: 'MuiButton-outlined',
      ghost: 'MuiButton-text',
      danger: 'MuiButton-contained MuiButton-colorError',
    }[kind]
    const sized = {
      sm: ' MuiButton-sizeSmall',
      md: '',
      lg: ' MuiButton-sizeLarge',
    }

    return muiButton(`${variant}${sized[size]}`, label, name)
  },
  iconButton: (label, name) =>
    `<button type="button" class="MuiIconButton-root" aria-label="${label}">${icon(name)}</button>`,
  badge: (kind, label) =>
    `<span class="MuiChip-root MuiChip-sizeSmall MuiChip-color${capital(kind)}"><span class="MuiChip-label">${label}</span></span>`,
  alert: (status, name, title, text) =>
    `<div role="alert" class="MuiPaper-root MuiAlert-root MuiAlert-standard${capital(status)}"><div class="MuiAlert-icon">${icon(name)}</div><div class="MuiAlert-message"><div class="MuiAlertTitle-root">${title}</div>${text}</div></div>`,
  input: (id, label, type, value) =>
    `<div class="MuiFormControl-root MuiTextField-root MuiFormControl-fullWidth"><label class="MuiInputLabel-root" for="${id}">${label}</label><div class="MuiOutlinedInput-root MuiInputBase-root"><input class="MuiOutlinedInput-input MuiInputBase-input" id="${id}" type="${type}" value="${value}"></div></div>`,
  select: (id, label, options) =>
    `<div class="MuiFormControl-root MuiTextField-root MuiFormControl-fullWidth"><label class="MuiInputLabel-root" for="${id}">${label}</label><div class="MuiOutlinedInput-root MuiInputBase-root"><select class="MuiNativeSelect-select MuiInputBase-input" id="${id}">${options.map((o) => `<option>${o}</option>`).join('')}</select></div></div>`,
  textarea: (id, label, value) =>
    `<div class="MuiFormControl-root MuiTextField-root MuiFormControl-fullWidth"><label class="MuiInputLabel-root" for="${id}">${label}</label><div class="MuiOutlinedInput-root MuiInputBase-root MuiInputBase-multiline"><textarea class="MuiInputBase-input" id="${id}" rows="2">${value}</textarea></div></div>`,
  checkbox: (label, checked) =>
    `<label class="MuiFormControlLabel-root"><input type="checkbox" class="MuiCheckbox-input"${checked ? ' checked' : ''}> ${label}</label>`,
  radio: (name, label, checked) =>
    `<label class="MuiFormControlLabel-root"><input type="radio" class="MuiRadio-input" name="${name}"${checked ? ' checked' : ''}> ${label}</label>`,
  toggle: (label, on) =>
    `<label class="MuiFormControlLabel-root"><input type="checkbox" role="switch" class="MuiSwitch-input"${on ? ' checked' : ''}> ${label}</label>`,
  choices: (label, name, options) =>
    `<div role="radiogroup" aria-label="${label}" class="MuiToggleButtonGroup-root">${options.map((o, i) => `<label class="MuiToggleButton-root${i === 0 ? ' Mui-selected' : ''}"><input type="radio" class="sr-only MuiRadio-input" name="${name}"${i === 0 ? ' checked' : ''}> ${o}</label>`).join('')}</div>`,
  tabs: (labels) =>
    `<div class="MuiTabs-root"><div role="tablist" class="MuiTabs-flexContainer">${labels.map((l, i) => `<button type="button" role="tab" class="MuiTab-root${i === 0 ? ' Mui-selected' : ''}" aria-selected="${i === 0}">${l}</button>`).join('')}</div></div>`,
  table: (head, rows) =>
    `<div class="MuiTableContainer-root"><table class="MuiTable-root"><thead><tr class="MuiTableRow-root">${head.map((h) => `<th class="MuiTableCell-root MuiTableCell-head">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr class="MuiTableRow-root MuiTableRow-hover">${row.map((cell) => `<td class="MuiTableCell-root">${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
  avatar: (initials) => `<div class="MuiAvatar-root">${initials}</div>`,
  progress: (label, percent) =>
    `<div class="stack tight"><div class="row between small"><span>${label}</span><span>${percent}%</span></div><div class="MuiLinearProgress-root"><div class="MuiLinearProgress-bar" style="width:${percent}%"></div></div></div>`,
  loading: () =>
    `<ul class="MuiList-root">${[
      ['New booking', '2 minutes ago'],
      ['Payment received', '1 hour ago'],
    ]
      .map(
        ([primary, secondary]) =>
          `<li class="MuiListItem-root"><span class="MuiListItemText-root"><span class="MuiListItemText-primary">${primary}</span><span class="MuiListItemText-secondary">${secondary}</span></span></li>`,
      )
      .join('')}</ul>`,
  dialog: (title, text, actions) =>
    `<div class="MuiDialog-paper" style="margin:0"><h3 class="MuiDialogTitle-root">${title}</h3><div class="MuiDialogContent-root"><p class="MuiTypography-root MuiTypography-body2">${text}</p></div><div class="MuiDialogActions-root">${actions}</div></div>`,
  extras: () =>
    `<div class="MuiSnackbarContent-root"><span>Changes saved</span><span style="margin-left:auto">${muiButton('MuiButton-text MuiButton-sizeSmall', '<span style="color:#fff">Undo</span>')}</span></div>`,
  mobile: (app, items) =>
    `<div class="phone"><header class="MuiPaper-root MuiAppBar-root" style="box-shadow:none"><div class="MuiToolbar-root" style="min-height:56px;padding:0 16px"><strong>${app}</strong></div></header><div class="phone-body">${mui.loading()}</div><nav class="MuiBottomNavigation-root" aria-label="Mobile navigation">${items.map((item, i) => `<button type="button" class="MuiBottomNavigationAction-root${i === 0 ? ' Mui-selected' : ''}">${icon(item.icon)}<span>${item.label}</span></button>`).join('')}</nav></div>`,
}

const MARKUP: Record<UiLibrary, Markup> = { SHADCN: shadcn, MUI: mui }

/** Layout of the bento only; everything a tile contains is styled by the kit. */
const LAYOUT_CSS = `
body { padding: 24px 0 40px; }
.bento { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 16px; }
.tile { grid-column: span 4; min-width: 0; padding: 20px; border-radius: 16px; background: #fff; border: 1px solid rgba(0,0,0,0.08); display: flex; flex-direction: column; gap: 14px; }
.tile.w6 { grid-column: span 6; }
.tile.w8 { grid-column: span 8; }
.tile.w12 { grid-column: span 12; }
.tile h2 { margin: 0; font-size: 0.8125rem; font-weight: 600; opacity: 0.65; font-family: var(--font-body); }
.stack { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.stack.tight { gap: 8px; }
.row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.row.between { justify-content: space-between; }
.small { font-size: 0.8125rem; }
.hero { margin-bottom: 20px; }
.hero h1 { margin: 0 0 6px; font-size: clamp(1.75rem, 4vw, 2.75rem); line-height: 1.15; color: var(--brand-primary-text); }
.hero p { margin: 0; font-size: 1rem; opacity: 0.75; }
.swatches { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 10px; }
.swatch { border-radius: 12px; padding: 12px; min-height: 92px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; border: 1px solid rgba(0,0,0,0.08); }
.swatch b { font-size: 0.8125rem; }
.swatch span { font-size: 0.6875rem; line-height: 1.35; }
.swatch .grade { align-self: flex-start; padding: 1px 6px; border-radius: 999px; border: 1px solid currentColor; font-weight: 600; }
.type p { margin: 0; }
.type .t1, .type .t2, .type .t3, .type .t4 { font-family: var(--font-heading); line-height: 1.2; }
.type .t1 { font-size: 2.25rem; font-weight: 700; }
.type .t2 { font-size: 1.75rem; font-weight: 600; }
.type .t3 { font-size: 1.375rem; font-weight: 600; }
.type .t4 { font-size: 1.125rem; font-weight: 500; }
.type .body { font-size: 0.9375rem; line-height: 1.6; }
.type .muted { font-size: 0.8125rem; opacity: 0.7; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
.kpi { border: 1px solid rgba(0,0,0,0.08); border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 4px; }
.kpi i, .kpi svg { color: var(--brand-primary-text); }
.kpi b { font-size: 1.375rem; font-family: var(--font-heading); }
.kpi span { font-size: 0.75rem; opacity: 0.7; }
.icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 8px; }
.icons figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 14px 6px; border-radius: 12px; background: rgba(0,0,0,0.03); }
.icons figure svg { width: 24px; height: 24px; }
.icons figcaption { font-size: 0.625rem; opacity: 0.7; text-align: center; overflow-wrap: anywhere; }
.tile [data-slot="dialog-footer"], .tile .MuiDialogActions-root { flex-wrap: wrap; }
.phones { display: flex; gap: 16px; flex-wrap: wrap; }
.phone { width: 320px; max-width: 100%; border: 6px solid #111; border-radius: 28px; overflow: hidden; background: #fff; display: flex; flex-direction: column; }
.phone-bar { padding: 14px 16px; border-bottom: 1px solid rgba(0,0,0,0.08); }
.phone-body { padding: 16px; min-height: 150px; }
.phone-nav { padding: 8px; align-items: center; }
@media (max-width: 1024px) { .tile, .tile.w8 { grid-column: span 6; } .tile.w12 { grid-column: span 12; } }
@media (max-width: 680px) { .tile, .tile.w6, .tile.w8, .tile.w12 { grid-column: span 12; } .tile { padding: 16px; } }
`

function grade(token: ColorToken): string {
  if (token.aaa) {
    return 'AAA'
  }

  return token.aa ? 'AA' : 'Low'
}

function swatches(tokens: ColorToken[]): string {
  return `<div class="swatches">${tokens
    .map(
      (token) =>
        `<div class="swatch" style="background:${token.hex};color:${token.foreground}"><div class="stack tight" style="gap:2px"><b>${escape(token.label)}</b><span>${token.hex}${token.isDefault ? ' · default' : ''}</span></div><span>Text ${token.foreground} · ${token.contrast.toFixed(2)}:1 <span class="grade">${grade(token)}</span></span></div>`,
    )
    .join('')}</div>`
}

/** One cell of the bento. `id` is its `data-tile`, which the editor scrolls to. */
function tile(id: string, title: string, body: string, width = ''): string {
  return `<section class="tile${width ? ` ${width}` : ''}" data-tile="${id}"><h2>${title}</h2>${body}</section>`
}

/**
 * A bento of the project's design system: its colors, fonts, icons and the
 * components its UI kit styles. Built from fixed markup and the same kit and
 * icons generated designs get, without the LLM.
 */
export function buildDesignSystemPreview(
  input: PreviewInput,
): DesignSystemPreview {
  const ui = MARKUP[input.designSystem]
  const icons = ICON_SETS[input.iconSet].icons
  const i = (concept: IconConcept) => icons[concept]
  const tokens = colorTokens(
    input.designSystem,
    input.colors,
    input.extraColors,
  )
  const name = escape(input.project.name)
  const client = escape(input.project.clientOrProduct)
  const inUse = tokens.filter(
    (token) =>
      !token.isDefault ||
      ['primary', 'secondary', 'accent', 'error'].includes(token.role),
  )

  const typography = `<div class="stack type"><p class="muted">Headings: ${escape(input.fonts.heading ?? 'Design system default')}. Body: ${escape(input.fonts.body ?? 'Design system default')}.</p><p class="t1">Heading 1</p><p class="t2">Heading 2</p><p class="t3">Heading 3</p><p class="t4">Heading 4</p><p class="body">Body text for ${name}. Clear sentences help people finish their task without stopping to think.</p><p class="muted">Muted text for hints and timestamps.</p></div>`

  const signIn = ui.card(
    `Sign in to ${name}`,
    'Use your work email.',
    `<div class="stack">${ui.input('preview-email', 'Email', 'email', 'you@example.com')}${ui.input('preview-password', 'Password', 'password', 'password')}${ui.checkbox('Keep me signed in', true)}${ui.button('primary', 'md', 'Sign in', i('lock'))}</div>`,
  )

  const kinds: Array<[ButtonKind, string]> = [
    ['primary', 'Primary'],
    ['secondary', 'Secondary'],
    ['outline', 'Outline'],
    ['ghost', 'Ghost'],
    ['danger', 'Delete'],
  ]
  const sizes: Size[] = ['sm', 'md', 'lg']
  const buttons = `<div class="stack">${kinds
    .map(
      ([kind, label]) =>
        `<div class="row">${sizes.map((size) => ui.button(kind, size, label, size === 'md' ? i(kind === 'danger' ? 'trash' : 'plus') : undefined)).join('')}</div>`,
    )
    .join(
      '',
    )}<div class="row">${ui.iconButton('Search', i('search'))}${ui.iconButton('Settings', i('settings'))}${ui.iconButton('Notifications', i('bell'))}</div></div>`

  const settings = `<div class="stack">${ui.tabs(['Profile', 'Alerts', 'Billing'])}${ui.toggle('Email updates', true)}${ui.toggle('Weekly summary', false)}<div class="row">${ui.radio('preview-plan', 'Monthly', true)}${ui.radio('preview-plan', 'Yearly', false)}</div>${ui.choices('Density', 'preview-density', ['Comfortable', 'Compact'])}${ui.select('preview-language', 'Language', ['English', 'ไทย'])}${ui.textarea('preview-note', 'Note', 'Deliver after 5 pm.')}</div>`

  const notifications = `<div class="stack">${ui.alert('success', i('check'), 'Payment received', 'A receipt is in your inbox.')}${ui.alert('info', i('info'), 'New version available', 'Reload to get the update.')}${ui.alert('warning', i('bell'), 'Card expires soon', 'Update it before 31 January.')}${ui.alert('error', i('close'), 'Upload failed', 'Check your connection and try again.')}<div class="row">${ui.badge('primary', 'New')}${ui.badge('accent', 'Popular')}${ui.badge('success', 'Paid')}${ui.badge('warning', 'Pending')}${ui.badge('info', 'Draft')}${ui.badge('error', 'Overdue')}</div>${ui.extras()}</div>`

  const person = (initials: string, fullName: string) =>
    `<span class="row" style="flex-wrap:nowrap">${ui.avatar(initials)}<span>${fullName}</span></span>`
  const orders = `${ui.table(
    ['Order', 'Customer', 'Status', 'Total'],
    [
      [
        '#1042',
        person('NS', 'Napat S.'),
        ui.badge('success', 'Paid'),
        '฿2,450',
      ],
      [
        '#1041',
        person('MK', 'Mali K.'),
        ui.badge('warning', 'Pending'),
        '฿890',
      ],
      [
        '#1040',
        person('JT', 'James T.'),
        ui.badge('info', 'Shipped'),
        '฿5,120',
      ],
      [
        '#1039',
        person('PW', 'Ploy W.'),
        ui.badge('error', 'Refunded'),
        '฿1,300',
      ],
    ],
  )}<div class="row between"><span class="small">Page 1 of 8</span><div class="row">${ui.button('outline', 'sm', 'Previous')}${ui.button('outline', 'sm', 'Next')}</div></div>`

  const kpi = (concept: IconConcept, value: string, label: string) =>
    `<div class="kpi">${icon(i(concept))}<b>${value}</b><span>${label}</span></div>`
  const stats = `<div class="stack"><div class="kpis">${kpi('cart', '1,284', 'Orders')}${kpi('user', '342', 'New customers')}${kpi('chart', '+12.4%', 'Revenue')}</div>${ui.progress('Monthly target', 68)}${ui.loading()}</div>`

  const iconGrid = `<div class="icons">${ICON_CONCEPTS.map((concept) => `<figure>${icon(icons[concept])}<figcaption>${icons[concept]}</figcaption></figure>`).join('')}</div>`

  const dialog = ui.dialog(
    'Cancel this booking?',
    'The room becomes available to others. You cannot undo this.',
    `${ui.button('outline', 'md', 'Keep booking')}${ui.button('danger', 'md', 'Cancel booking')}`,
  )

  const mobile = input.project.platforms.includes('MOBILE')
    ? tile(
        'mobile',
        'Mobile',
        `<div class="phones">${ui.mobile(name, [
          { icon: i('home'), label: 'Home' },
          { icon: i('search'), label: 'Search' },
          { icon: i('user'), label: 'Profile' },
        ])}</div>`,
        'w12',
      )
    : ''

  const document = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Design system preview: ${name}</title>
<style>${LAYOUT_CSS}</style>
</head>
<body>
<main data-layout="container">
<div class="hero"><h1>${name}</h1><p>Design system preview for ${client}</p></div>
<div class="bento">
${tile('colors', 'Colors', swatches(inUse), 'w8')}
${tile('type', 'Typography', typography)}
${tile('sign-in', 'Sign in', signIn)}
${tile('buttons', 'Buttons', buttons, 'w8')}
${tile('settings', 'Settings', settings)}
${tile('notifications', 'Notifications', notifications)}
${tile('stats', 'Stats', stats)}
${tile('orders', 'Orders', orders, 'w8')}
${tile('dialog', 'Dialog', dialog)}
${tile('icons', `Icons: ${escape(ICON_SETS[input.iconSet].label)}`, iconGrid, 'w12')}
${mobile}
</div>
</main>
</body>
</html>`

  return {
    html: applyUiKit(
      document,
      input.designSystem,
      input.colors,
      input.minContrast,
      {
        fonts: input.fonts,
        iconSet: input.iconSet,
      },
    ),
    tokens,
  }
}
