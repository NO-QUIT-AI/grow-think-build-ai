import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { facingRotation, sideCameraPosition, toScenePosition } from './survival-scene';

describe('side-scrolling 3D scene mapping', () => {
  it('maps simulation right and left to screen right and left', () => {
    assert.ok(toScenePosition({ x: 800, y: 500 })[0] < toScenePosition({ x: 1000, y: 500 })[0]);
    assert.equal(toScenePosition({ x: 800, y: 500 })[2], toScenePosition({ x: 1000, y: 500 })[2]);
  });
  it('keeps the camera on the side while following horizontal movement', () => {
    const a = sideCameraPosition({ x: 300, y: 160 });
    const b = sideCameraPosition({ x: 900, y: 900 });
    assert.equal(a[2], 11.5);
    assert.equal(b[2], 11.5);
    assert.ok(b[0] > a[0]);
  });
  it('turns the soldier toward the movement direction', () => {
    assert.equal(facingRotation(1), Math.PI / 2);
    assert.equal(facingRotation(-1), -Math.PI / 2);
  });
});
