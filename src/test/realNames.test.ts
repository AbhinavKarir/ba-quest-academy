import { describe, expect, it } from 'vitest'
import { BANKS_AND_REGULATORS, ORDINARY_WORD_NAMES, findRealName } from './realNames'

describe('findRealName (copy rule: no real product names)', () => {
  it('flags a proper name written as one', () => {
    expect(findRealName('Pay with your Visa card.', BANKS_AND_REGULATORS)).toBe('Visa')
    expect(findRealName('Send an Interac transfer.', BANKS_AND_REGULATORS)).toBe('Interac')
    expect(findRealName('A client of RBC.', BANKS_AND_REGULATORS)).toBe('RBC')
    expect(findRealName('An EQ Bank account.', BANKS_AND_REGULATORS)).toBe('EQ Bank')
  })

  it('flags other names in any case', () => {
    expect(findRealName('Pay with your MasterCard.', BANKS_AND_REGULATORS)).toBe('MasterCard')
    expect(findRealName('An EQ bank account.', BANKS_AND_REGULATORS)).toBe('EQ bank')
    expect(findRealName('A Royal bank client.', BANKS_AND_REGULATORS)).toBe('Royal bank')
    expect(findRealName('A Td client.', BANKS_AND_REGULATORS)).toBe('Td')
    expect(findRealName('A client of Rbc.', BANKS_AND_REGULATORS)).toBe('Rbc')
    expect(findRealName('pipeda says', BANKS_AND_REGULATORS)).toBe('pipeda')
  })

  it('keeps names that are also ordinary words case-sensitive', () => {
    expect(ORDINARY_WORD_NAMES).toEqual(['Visa', 'Tangerine', 'National Bank', 'Imperial Bank'])
    expect(findRealName('A newcomer with a travel visa opens an account.', BANKS_AND_REGULATORS)).toBeNull()
    expect(findRealName('Bank of the national bank kind.', BANKS_AND_REGULATORS)).toBeNull()
    expect(findRealName('A tangerine is a fruit.', BANKS_AND_REGULATORS)).toBeNull()
    expect(findRealName('An imperial bank of old.', BANKS_AND_REGULATORS)).toBeNull()
    expect(findRealName('A Tangerine account.', BANKS_AND_REGULATORS)).toBe('Tangerine')
    expect(findRealName('A National Bank account.', BANKS_AND_REGULATORS)).toBe('National Bank')
  })

  it('matches whole words only', () => {
    expect(findRealName('TDS and RBCX are not names here.', BANKS_AND_REGULATORS)).toBeNull()
    expect(findRealName('Visas', BANKS_AND_REGULATORS)).toBeNull()
    expect(findRealName('An outdated atbash cipher.', BANKS_AND_REGULATORS)).toBeNull()
  })

  it('takes extra names per content area, with their own case-sensitive list', () => {
    expect(findRealName('Track it in Jira.', [...BANKS_AND_REGULATORS, 'Jira'])).toBe('Jira')
    expect(findRealName('Track it in jira.', [...BANKS_AND_REGULATORS, 'Jira'])).toBe('jira')
    const sensitive = [...ORDINARY_WORD_NAMES, 'Confluence']
    expect(findRealName('A confluence of rivers.', ['Confluence'], sensitive)).toBeNull()
    expect(findRealName('Write it in Confluence.', ['Confluence'], sensitive)).toBe('Confluence')
  })
})
