import Testing
@testable import FuelstrideDesign

@Suite struct MotionTests {
    @Test func motionRolesMatchTheGeneratedSprings() {
        #expect(MotionRole.allCases.count == 4)
        #expect(MotionRole.spatialFast.token == GeneratedTokens.Motion.spatialFast)
        #expect(MotionRole.spatialDefault.token == GeneratedTokens.Motion.spatialDefault)
        #expect(MotionRole.spatialBouncy.token == GeneratedTokens.Motion.spatialBouncy)
        #expect(MotionRole.effectsDefault.token == GeneratedTokens.Motion.effectsDefault)
        #expect(MotionRole.spatialBouncy.token.dampingRatio == 0.6)
        #expect(MotionRole.spatialBouncy.token.stiffness == 400)
    }

    @Test func resolvesSpringsWhenMotionIsAllowed() {
        let spec = Motion.spec(for: .spatialFast, reduceMotion: false)
        #expect(spec.kind == .spring)
        #expect(spec.response == GeneratedTokens.Motion.spatialFast.response)
        #expect(spec.dampingRatio == GeneratedTokens.Motion.spatialFast.dampingRatio)
        #expect(spec.duration == GeneratedTokens.Motion.spatialFast.response)
    }

    @Test func replacesMovementWithAShortCrossFadeWhenReduceMotionIsOn() {
        let spec = Motion.spec(for: .spatialDefault, reduceMotion: true)
        #expect(spec.kind == .crossfade)
        #expect(spec.duration == Motion.crossfadeDuration)
        #expect(spec.duration == 0.15)
        #expect(spec.dampingRatio == 1)
    }
}
