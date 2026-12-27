import { expect, test } from 'vitest'
import { fitObject, intersectsRect } from './index'

const circle = { id:'c', name:'Clock', kind:'circle' as const, x:0, y:0, width:100, height:100 }
test('a circle excludes the corners of its bounding box and tangencies', () => {
  expect(intersectsRect(circle, { x:0,y:0,width:10,height:10 })).toBe(false)
  expect(intersectsRect(circle, { x:100,y:40,width:10,height:20 })).toBe(false)
  expect(intersectsRect(circle, { x:49,y:49,width:2,height:2 })).toBe(true)
})
test('clamping preserves equal dimensions and prevents off-wall drags', () => {
  expect(fitObject({...circle,x:500,y:-90},{width:150,height:70})).toMatchObject({
    x:80,y:0,width:70,height:70,
  })
})
