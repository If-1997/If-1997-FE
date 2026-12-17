import { api } from '../../api/client.ts'

export const sector = {
  ELECTRONICS:'전자', AUTOMOTIVE:'자동차', CONSTRUCTION:'건설', BANKING:'은행',
  INTERNET_TELECOM:'통신', RETAIL_FOOD:'유통',
  CHEMICALS:'화학', SHIPBUILDING:'조선', SECURITIES:'증권',
}
export const level = {LOW:'낮음', MEDIUM:'중간', HIGH:'높음'}
export type Company = {code:string, name:string, sector:keyof typeof sector, debtLevel:keyof typeof level, exportLevel:keyof typeof level}

export function getCompanies() {
  return api<Company[]>('companies')
}
