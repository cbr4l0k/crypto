use std::ops::{Add, Div, Mul, Neg, Sub};
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Field {
    pub p: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct F {
    pub val: u64,
    pub p: u64,
}

impl Field {
    pub fn new(p: u64) -> Self {
        Self { p }
    }
    pub fn elem(&self, val: u64) -> F {
        F {
            val: val.rem_euclid(self.p),
            p: self.p,
        }
    }
    pub fn zero(&self) -> F {
        self.elem(0)
    }
    pub fn one(&self) -> F {
        self.elem(1)
    }
}

impl F {
    pub fn child(self, val: u64) -> Self {
        Self { val, p: self.p }
    }
    pub fn pow(&self, exp: u64) -> Self {
        let mut base = self.val;
        for i in (0..exp.ilog2()).rev() {
            base = (base * base).rem_euclid(self.p);
            if ((exp >> i) & 1) == 1 {
                base = (self.val * base).rem_euclid(self.p);
            }
        }
        Self {
            val: base,
            p: self.p,
        }
    }
    pub fn inv(self) -> Self {
        let (g, x, _) = extended_gcd(self.val as i64, self.p as i64);
        assert_eq!(g, 1);
        Self {
            val: x.rem_euclid(self.p as i64) as u64,
            p: self.p,
        }
    }
}

pub fn extended_gcd(a: i64, b: i64) -> (i64, i64, i64) {
    if b == 0 {
        (a, 1, 0)
    } else {
        let (g, x1, y1) = extended_gcd(b, a.rem_euclid(b));
        let x = y1;
        let y = x1 - (a / b) * y1;
        (g, x, y)
    }
}

impl Add for F {
    type Output = Self;
    fn add(self, rhs: Self) -> Self::Output {
        assert_eq!(self.p, rhs.p);
        self.child((self.val + rhs.val).rem_euclid(self.p))
    }
}

impl Sub for F {
    type Output = Self;
    fn sub(self, rhs: Self) -> Self::Output {
        assert_eq!(self.p, rhs.p);
        self.child((self.val as i64 - rhs.val as i64).rem_euclid(self.p as i64) as u64)
    }
}

impl Mul for F {
    type Output = Self;
    fn mul(self, rhs: Self) -> Self::Output {
        assert_eq!(self.p, rhs.p);
        self.child((self.val * rhs.val).rem_euclid(self.p))
    }
}

impl Neg for F {
    type Output = Self;
    fn neg(self) -> Self::Output {
        self.child((self.p - self.val).rem_euclid(self.p))
    }
}

impl Div for F {
    type Output = Self;
    fn div(self, rhs: Self) -> Self::Output {
        assert_eq!(self.p, rhs.p);
        self.child((self.val * rhs.inv().val).rem_euclid(self.p))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn test_inv() {
        let p = 17;
        let field = Field::new(p);
        for i in 1..p {
            let a = field.elem(i);
            let inv_a = a.inv();
            assert_eq!((a.val * inv_a.val).rem_euclid(p), 1);
        }
    }
    // test all of the operators
    #[test]
    fn test_ops() {
        let p = 17;
        let field = Field::new(p);
        let a = field.elem(3);
        let b = field.elem(5);
        assert_eq!((a + b).val, 8);
        assert_eq!((a - b).val, 15);
        assert_eq!((a * b).val, 15);
        assert_eq!((-a).val, 14);
        assert_eq!((a / b).val, 4);

        // test with larger numbers
        let c = field.elem(20);
        let d = field.elem(30);
        assert_eq!((c + d).val, 16);
        assert_eq!((c - d).val, 7);
        assert_eq!((c * d).val, 5);
        assert_eq!((-c).val, 14);
        assert_eq!((c / d).val, 12);
    }
}
