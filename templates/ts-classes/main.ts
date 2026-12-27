interface Drawable {
  draw(): string;
}

abstract class Shape implements Drawable {
  static count = 0;

  // A modifier on a parameter creates the property.
  constructor(protected readonly name: string) {
    Shape.count += 1;
  }

  abstract get area(): number;

  draw(): string {
    return `${this.name} with area ${this.area.toFixed(1)}`;
  }
}

class Circle extends Shape {
  constructor(private radius: number) {
    super('Circle');
  }

  get area(): number {
    return Math.PI * this.radius ** 2;
  }

  grow(by: number): void {
    this.radius += by;
  }
}

class Rectangle extends Shape {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    super('Rectangle');
  }

  override get area(): number {
    return this.width * this.height;
  }
}

const circle = new Circle(2);
circle.grow(1);

const shapes: Shape[] = [circle, new Rectangle(3, 4)];
for (const shape of shapes) console.log(shape.draw());
console.log('Created:', Shape.count);
