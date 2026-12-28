import type { SVGProps } from 'react'

const p = (d: string) =>
  function Icon(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
        <path d={d} />
      </svg>
    )
  }

export const IconPlay = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}><path d="M8 5.5v13l11-6.5z" /></svg>
)
export const IconPause = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
)
export const IconUpload = p('M12 16V4m0 0 4 4m-4-4L8 8M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3')
export const IconDownload = p('M12 4v12m0 0 4-4m-4 4-4-4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3')
export const IconExport = p('M12 3v11m0 0 4-4m-4 4-4-4M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4')
export const IconUndo = p('M9 14 4 9l5-5M4 9h9a7 7 0 0 1 0 14h-3')
export const IconRedo = p('m15 14 5-5-5-5M20 9h-9a7 7 0 0 0 0 14h3')
export const IconScissors = p('M6 6l12 12M18 6 6 18M6 6a2 2 0 1 1 2 2 2 2 0 0 1-2-2Zm12 0a2 2 0 1 1 2 2 2 2 0 0 1-2-2ZM6 18a2 2 0 1 1 2 2 2 2 0 0 1-2-2Zm12 0a2 2 0 1 1 2 2 2 2 0 0 1-2-2Z')
export const IconText = p('M5 5h14M12 5v14M9 19h6')
export const IconFilter = p('M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2a1 1 0 0 1-.4.8L15 12v5l-3 2v-7L4.4 7.8A1 1 0 0 1 4 7Z')
export const IconSparkles = p('M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7ZM19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8ZM5 16l.6 1.5L7 18l-1.4.6L5 20l-.6-1.4L3 18l1.4-.5Z')
export const IconMusic = p('M9 18V5l10-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm10-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z')
export const IconCaption = p('M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM7 12h4M7 15.5h7M14 12h3')
export const IconTrash = p('M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m3 0-.8 12a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9L5.4 7')
export const IconCopy = p('M9 9h10a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1ZM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1')
export const IconFilm = p('M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4')
export const IconPalette = p('M12 3a9 9 0 1 0 0 18c1.5 0 2-.8 2-1.8 0-.8-.6-1.2-.6-2 0-.9.7-1.4 1.7-1.4H17a4 4 0 0 0 4-4c0-4.9-4-8.8-9-8.8ZM7.5 12h.01M12 7.5h.01M16.5 12h.01')
export const IconSliders = p('M5 6h9M18 6h1M5 12h3M12 12h7M5 18h11M20 18h-1M17 4v4M10 10v4M18 16v4')
export const IconMcp = p('M12 3v3m0 12v3M3 12h3m12 0h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 0v0')
export const IconBot = p('M12 8V4m0 0H9m3 0h3M5 9a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1Zm3 4h.01M16 13h.01M9 16h6')
export const IconClose = p('M6 6l12 12M18 6 6 18')
export const IconPlus = p('M12 5v14M5 12h14')
export const IconChevronL = p('m14 6-6 6 6 6')
export const IconChevronR = p('m10 6 6 6-6 6')
export const IconReset = p('M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5')
export const IconFullscreen = p('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5')
export const IconStop = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
)
export const IconLoop = p('M17 2.5 21 6l-4 3.5M21 6H8a5 5 0 0 0-5 5M7 21.5 3 18l4-3.5M3 18h13a5 5 0 0 0 5-5')
export const IconCheck = p('m4.5 12.5 5 5 10-11')
export const IconMountain = p('m3 20 6-11 4 6 3-4 5 9ZM12 3h.01')
export const IconEye = p('M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Zm9.5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z')
export const IconEyeOff = p('M4 4l16 16M9.9 6.2A9.4 9.4 0 0 1 12 5c6 0 9.5 7 9.5 7a17.6 17.6 0 0 1-3.4 3.9M6 8.6A16.9 16.9 0 0 0 2.5 12S6 19 12 19c1.2 0 2.3-.3 3.3-.7M9.9 9.9a3 3 0 0 0 4.2 4.2')
export const IconMagnet = p('M6 3v8a6 6 0 0 0 12 0V3M6 3h4v5H6zm8 0h4v5h-4zM6 11h4M14 11h4')
export const IconFit = p('M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4M8 12h8')
export const IconFolder = p('M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z')
export const IconImage = p('M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm0 0 5 5 3-3 6 6M9 10h.01')
export const IconGrid = p('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z')
export const IconKeyboard = p('M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm3 4h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10')
export const IconDiamond = p('m12 3 7 9-7 9-7-9Z')
export const IconFlag = p('M5 21V4m0 1h12l-2.5 3.5L17 12H5')
export const IconPrevFrame = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}><path d="M7 5h2.5v14H7zM19 6v12L10 12z" /></svg>
)
export const IconNextFrame = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}><path d="M14.5 5H17v14h-2.5zM5 6v12l9-6z" /></svg>
)
export const IconMask = p('M12 3a9 9 0 1 0 0 18c2 0 3.6-1.3 3.6-3 0-1-.5-1.7-1.3-2.2-.5-.3-.8-.8-.8-1.3 0-1 .8-1.7 1.9-1.7H17a4 4 0 0 0 4-4C21 5.6 17 3 12 3ZM7.5 11.5h.01M11 8h.01M15.5 11h.01')

export const IconFlip = p('M12 4v16M7 8l-3 4 3 4M17 8l3 4-3 4')
export const IconRotate = p('M21 12a9 9 0 1 1-2.6-6.3M21 3v6h-6')
export const IconHome = p('M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M9.5 20v-5.5h5V20')
export const IconGauge = p('M4.5 19a8.5 8.5 0 1 1 15 0M12 15l4-4.5M12 18.5h.01M3 21h18')
export const IconPerson = p('M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9.5c1.1-3.8 3.7-5.5 7-5.5s5.9 1.7 7 5.5')
export const IconSave = p('M5 3h11l3 3v15H5V3Zm2 2v5h10V5H7Zm1 16v-6h8v6')
