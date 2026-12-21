import Foundation
import HealthKit
import FuelstrideKit

/// Converts HealthKit objects into the plain records the Kit maps and tests.
enum HealthKitExtractor {
    static func activity(for type: HKWorkoutActivityType) -> HealthActivity {
        let activities: [HKWorkoutActivityType: HealthActivity] = [
            .running: .running,
            .walking: .walking,
            .hiking: .hiking,
            .cycling: .cycling,
            .swimming: .swimming,
            .rowing: .rowing,
            .traditionalStrengthTraining: .strengthTraining,
            .functionalStrengthTraining: .functionalStrengthTraining,
            .highIntensityIntervalTraining: .hiit,
            .yoga: .yoga,
            .pilates: .pilates,
            .crossTraining: .crossTraining,
            .crossCountrySkiing: .crossCountrySkiing,
            .downhillSkiing: .downhillSkiing,
            .snowboarding: .snowboarding,
            .paddleSports: .paddling,
            .tennis: .tennis,
            .basketball: .basketball,
            .soccer: .soccer,
            .americanFootball: .football,
            .rugby: .rugby
        ]
        return activities[type] ?? .other
    }

    static func workoutRecord(from sample: HKSample) -> HealthWorkoutRecord? {
        guard let workout = sample as? HKWorkout else {
            return nil
        }
        let source = workout.sourceRevision.source
        var deviceName = nonEmpty(workout.device?.name)
        if deviceName == nil {
            deviceName = nonEmpty(workout.sourceRevision.productType)
        }
        return HealthWorkoutRecord(
            sourceRecordId: workout.uuid.uuidString,
            activity: activity(for: workout.workoutActivityType),
            start: workout.startDate,
            end: workout.endDate,
            durationS: workout.duration,
            distanceM: distance(in: workout),
            elevationGainM: nil,
            activeEnergyKcal: sum(in: workout, type: .activeEnergyBurned, unit: .kilocalorie()),
            avgHeartRateBpm: average(in: workout, type: .heartRate, unit: heartRateUnit),
            maxHeartRateBpm: maximum(in: workout, type: .heartRate, unit: heartRateUnit),
            avgPowerW: nil,
            avgCadenceRpm: nil,
            originApp: nonEmpty(source.name),
            originDevice: nonEmpty(deviceName)
        )
    }

    static func metricRecord(from sample: HKSample, kind: HealthMetricKind) -> HealthMetricRecord? {
        guard let quantitySample = sample as? HKQuantitySample else {
            return nil
        }
        let value = quantitySample.quantity.doubleValue(for: unit(for: kind))
        return HealthMetricRecord(
            sourceRecordId: quantitySample.uuid.uuidString,
            kind: kind,
            value: value,
            start: quantitySample.startDate,
            end: quantitySample.endDate
        )
    }

    static func sleepSample(from sample: HKSample) -> HealthKitSleepSample? {
        guard let categorySample = sample as? HKCategorySample,
              let value = HKCategoryValueSleepAnalysis(rawValue: categorySample.value),
              let stage = sleepStage(for: value)
        else {
            return nil
        }
        return HealthKitSleepSample(
            sourceRecordId: categorySample.uuid.uuidString,
            sourceBundle: categorySample.sourceRevision.source.bundleIdentifier,
            start: categorySample.startDate,
            end: categorySample.endDate,
            stage: stage
        )
    }

    private static func sleepStage(for value: HKCategoryValueSleepAnalysis) -> HealthKitSleepStage? {
        switch value {
        case .inBed:
            return .inBed
        case .awake:
            return .awake
        case .asleepUnspecified, .asleepCore:
            return .light
        case .asleepDeep:
            return .deep
        case .asleepREM:
            return .rem
        default:
            return nil
        }
    }

    static func unit(for kind: HealthMetricKind) -> HKUnit {
        switch kind {
        case .steps:
            return .count()
        case .activeEnergyKcal, .restingEnergyKcal:
            return .kilocalorie()
        case .restingHeartRate, .heartRate:
            return heartRateUnit
        case .hrvSDNN:
            return .secondUnit(with: .milli)
        case .vo2Max:
            return HKUnit.literUnit(with: .milli)
                .unitDivided(by: HKUnit.gramUnit(with: .kilo))
                .unitDivided(by: HKUnit.minute())
        case .bodyMassKg:
            return .gramUnit(with: .kilo)
        case .bodyFatFraction:
            return .percent()
        }
    }

    private static var heartRateUnit: HKUnit {
        HKUnit.count().unitDivided(by: HKUnit.minute())
    }

    private static func distance(in workout: HKWorkout) -> Double? {
        let identifiers: [HKQuantityTypeIdentifier] = [
            .distanceWalkingRunning,
            .distanceCycling,
            .distanceSwimming,
            .distanceWheelchair
        ]
        for identifier in identifiers {
            if let value = sum(in: workout, type: identifier, unit: .meter()) {
                return value
            }
        }
        return nil
    }

    private static func statistics(
        in workout: HKWorkout,
        type identifier: HKQuantityTypeIdentifier
    ) -> HKStatistics? {
        workout.statistics(for: HKQuantityType(identifier))
    }

    private static func sum(
        in workout: HKWorkout,
        type identifier: HKQuantityTypeIdentifier,
        unit: HKUnit
    ) -> Double? {
        statistics(in: workout, type: identifier)?.sumQuantity()?.doubleValue(for: unit)
    }

    private static func average(
        in workout: HKWorkout,
        type identifier: HKQuantityTypeIdentifier,
        unit: HKUnit
    ) -> Double? {
        statistics(in: workout, type: identifier)?.averageQuantity()?.doubleValue(for: unit)
    }

    private static func maximum(
        in workout: HKWorkout,
        type identifier: HKQuantityTypeIdentifier,
        unit: HKUnit
    ) -> Double? {
        statistics(in: workout, type: identifier)?.maximumQuantity()?.doubleValue(for: unit)
    }

    private static func nonEmpty(_ value: String?) -> String? {
        guard let value, !value.isEmpty else { return nil }
        return value
    }
}
