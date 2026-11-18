export class Vector {
  constructor(
    private _x: number,
    private _y: number,
  ) {}

  get x() {
    return this._x;
  }

  get y() {
    return this._y;
  }

  /**
   * 以原点为中心，渲染
   */
  rotate(angle: number) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    const x = this._x;
    const y = this._y;

    this._x = x * c - y * s;
    this._y = x * s + y * c;

    return this;
  }

  /**
   * 与另外一个向量的点积
   */
  dot(v: Vector) {
    return this._x * v._x + this._y * v._y;
  }

  /**
   * 与另外一个向量相乘
   */
  add(v: Vector) {
    this._x += v._x;
    this._y += v._y;
    return this;
  }

  /**
   * 与另外一个向量相减
   */
  subtract(v: Vector) {
    this._x -= v._x;
    this._y -= v._y;
    return this;
  }

  /**
   * 与另外一个向量相乘
   */
  multiply(v: Vector) {
    this._x *= v._x;
    this._y *= v._y;
    return this;
  }

  /**
   * 与另外一个向量相除
   */
  divide(v: Vector) {
    this._x /= v._x;
    this._y /= v._y;
    return this;
  }

  /**
   * 乘以某个系数
   */
  multiplyScalar(scalar: number) {
    this._x *= scalar;
    this._y *= scalar;
    return this;
  }

  /**
   * 除以某个系数
   */
  divideScalar(scalar: number) {
    return this.multiplyScalar(1 / scalar);
  }

  /**
   * 归一化
   */
  normalize() {
    return this.divideScalar(this.length() || 1);
  }

  /**
   * 模长
   */
  length() {
    return Math.sqrt(this._x * this._x + this._y * this._y);
  }

  /**
   * 克隆
   */
  clone() {
    return new Vector(this._x, this._y);
  }

  pair() {
    return [this._x, this._y];
  }
}
