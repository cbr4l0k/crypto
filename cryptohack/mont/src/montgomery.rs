use std::ops::Neg;

use crate::field::{F, Field};

#[derive(Debug, Clone, Copy)]
pub struct MontCurve {
    pub f: Field,
    pub a: F,
    pub b: F,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AffinePoint {
    pub x: F,
    pub y: F,
    pub inf: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct XZPoint {
    pub x: F,
    pub y: F,
}

impl AffinePoint {
    pub fn new(x: F, y: F) -> Self {
        Self {
            x,
            y,
            inf: x.val == 0 && y.val == 0,
        }
    }
}

impl Neg for AffinePoint {
    type Output = Self;
    fn neg(self) -> Self::Output {
        Self::new(self.x, -self.y)
    }
}

impl MontCurve {
    pub fn new(f: Field, a: F, b: F) -> Self {
        assert_ne!(b, f.zero());
        assert_ne!(a.pow(2), f.elem(4));
        Self { f, a, b }
    }
    pub fn is_on_curve(&self, p: AffinePoint) -> bool {
        let left = self.b * p.y.pow(2);
        let right = p.x * (p.x.pow(2) + (self.a * p.x) + self.f.one());
        left == right
    }
}
