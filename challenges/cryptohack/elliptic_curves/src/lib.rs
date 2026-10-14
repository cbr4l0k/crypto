pub struct EllipticCurve {
    pub a: i64,
    pub b: i64,
    pub p: i64,
}

#[derive(PartialEq, Debug, Copy, Clone)]
pub struct ECPoint {
    pub x: i64,
    pub y: i64,
}

impl EllipticCurve {
    pub fn compute_y2(&self, x: i64) -> i64 {
        modpow(x as usize, 3, self.p as usize) as i64 + (self.a * x) + self.b
    }
    fn s_diff(&self, x1: i64, y1: i64, x2: i64, y2: i64) -> i64 {
        let y_diff = (y2 - y1).rem_euclid(self.p);
        let x_diff = (x2 - x1).rem_euclid(self.p);
        let x_diff_inv = egcd(x_diff, self.p).1.rem_euclid(self.p);
        (y_diff * x_diff_inv).rem_euclid(self.p)
    }
    fn s_same(&self, x: i64, y: i64) -> i64 {
        let y_inv = egcd(2 * y, self.p).1.rem_euclid(self.p);
        ((3 * x * x + self.a) * y_inv).rem_euclid(self.p)
    }
    pub fn add_ecpoints(&self, p1: &ECPoint, p2: &ECPoint) -> ECPoint {
        // if p1.x and p2.x are the same, and p1.y ≡ p2.y
        let s = if p1 == p2 {
            self.s_same(p1.x, p1.y)
        } else {
            self.s_diff(p1.x, p1.y, p2.x, p2.y)
        };
        let x = ((s * s) - p1.x - p2.x).rem_euclid(self.p);
        let y = (s * (p1.x - x) - p1.y).rem_euclid(self.p);

        ECPoint { x, y }
    }
    pub fn double_and_add(&self, d: i64, p: &ECPoint) -> ECPoint {
        let mut t = *p;
        for i in (0..d.ilog2()).rev() {
            t = self.add_ecpoints(&t, &t);
            if ((d >> i) & 1) == 1 {
                t = self.add_ecpoints(&t, p);
            }
        }
        t
    }
}

#[macro_export]
macro_rules! point {
    ($x:expr, $y:expr) => {
        ECPoint { x: $x, y: $y }
    };
}

pub fn egcd(a: i64, b: i64) -> (i64, i64, i64) {
    if b == 0 {
        (a, 1, 0)
    } else {
        let (g, x, y) = egcd(b, a % b);
        (g, y, x - (a / b) * y)
    }
}

pub fn modpow(n: usize, x: usize, p: usize) -> usize {
    let mut t = n;
    for i in (0..x.ilog2()).rev() {
        t = (t * t).rem_euclid(p);
        if ((x >> i) & 1) == 1 {
            t = (n * t).rem_euclid(p);
        }
    }
    t
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn egcd_is_working() {
        let (g, x, y) = egcd(30, 21);
        assert_eq!(g, 3);
        assert_eq!(x * 30 + y * 21, g);
    }
    #[test]
    fn ecpoints_addition() {
        let curve = EllipticCurve {
            a: 497,
            b: 1768,
            p: 9739,
        };
        let p1 = ECPoint { x: 5274, y: 2841 };
        let p2 = ECPoint { x: 8669, y: 740 };
        assert_eq!(curve.add_ecpoints(&p1, &p2), ECPoint { x: 1024, y: 4440 });
        assert_eq!(curve.add_ecpoints(&p1, &p1), ECPoint { x: 7284, y: 2107 });
    }
    #[test]
    fn ecpoints_double_and_add() {
        let curve = EllipticCurve {
            a: 497,
            b: 1768,
            p: 9739,
        };
        let d = 1337;
        let p = ECPoint { x: 5323, y: 5438 };
        assert_eq!(curve.double_and_add(d, &p), ECPoint { x: 1089, y: 6931 });
    }
    #[test]
    fn modpow_works() {
        let n = 30;
        let x = 26;
        let p = 17;
        assert_eq!(modpow(n, x, p), 16);
    }
}
