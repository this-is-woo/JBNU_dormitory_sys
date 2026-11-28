import { findCollege } from '../data/colleges.js'
import { DORMITORIES } from '../data/dormitories.js'

// 코드 → 화면에 보이는 이름 (관리자 페이지)
export const dormName = (code) => DORMITORIES.find((d) => d.code === code)?.name ?? code
export const collegeName = (code) => findCollege(code)?.name ?? ''
