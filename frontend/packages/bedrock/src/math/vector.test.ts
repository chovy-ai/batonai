import { Vector } from './vector';

describe('Vector', () => {
  let vector: Vector;

  beforeEach(() => {
    // 在每个测试用例之前创建一个新的实例
    vector = new Vector(2, 3);
  });

  it('should return the correct x value', () => {
    expect(vector.x).toBe(2);
  });

  it('should return the correct y value', () => {
    expect(vector.y).toBe(3);
  });

  it('should rotate the vector correctly', () => {
    vector.rotate(Math.PI / 2);
    expect(vector.pair()).toEqual([-3, 2]);
  });

  it('should calculate the dot product correctly', () => {
    const otherVector = new Vector(4, 5);
    const dotProduct = vector.dot(otherVector);
    expect(dotProduct).toBe(23);
  });

  it('should add another vector correctly', () => {
    const otherVector = new Vector(1, 2);
    vector.add(otherVector);
    expect(vector.pair()).toEqual([3, 5]);
  });

  it('should subtract another vector correctly', () => {
    const otherVector = new Vector(1, 2);
    vector.subtract(otherVector);
    expect(vector.pair()).toEqual([1, 1]);
  });

  it('should multiply with another vector correctly', () => {
    const otherVector = new Vector(2, 3);
    vector.multiply(otherVector);
    expect(vector.pair()).toEqual([4, 9]);
  });

  it('should divide by another vector correctly', () => {
    const otherVector = new Vector(2, 3);
    vector.divide(otherVector);
    expect(vector.pair()).toEqual([1, 1]);
  });

  it('should multiply by a scalar correctly', () => {
    vector.multiplyScalar(2);
    expect(vector.pair()).toEqual([4, 6]);
  });

  it('should divide by a scalar correctly', () => {
    vector.divideScalar(2);
    expect(vector.pair()).toEqual([1, 1.5]);
  });

  it('should normalize the vector correctly', () => {
    vector.normalize();
    expect(vector.pair()).toEqual([0.5547001962252291, 0.8320502943378437]);
  });

  it('should calculate the length correctly', () => {
    const length = vector.length();
    expect(length).toBeCloseTo(3.605551275463989);
  });
});
