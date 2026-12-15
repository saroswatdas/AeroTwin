from typing import Literal
from pydantic import BaseModel, Field, model_validator


class Blade(BaseModel):
    length: float = Field(0.12, gt=0, le=5)
    area: float = Field(0.0002, gt=0, le=1)
    perimeter: float = Field(0.06, gt=0, le=5)
    density: float = Field(8190, gt=0, le=30000)
    conductivity: float = Field(20, gt=0, le=1000)
    specific_heat: float = Field(435, gt=0, le=10000)
    root: float = Field(550, gt=0, le=5000)
    hot_tip: float = Field(1100, gt=0, le=5000)
    ambient: float = Field(600, gt=0, le=5000)
    initial: float = Field(600, gt=0, le=5000)
    h: float = Field(180, ge=0, le=100000)
    duration: float = Field(120, gt=0, le=100000)


class Pinn(BaseModel):
    epochs: int = Field(50, ge=1, le=10000)
    layers: int = Field(2, ge=1, le=8)
    width: int = Field(24, ge=4, le=256)
    collocation: int = Field(64, ge=8, le=4096)
    learning_rate: float = Field(0.002, gt=0, le=0.1)
    seed: int = Field(42, ge=0, le=2**31 - 1)
    physics_weight: float = Field(1, ge=0, le=1000)
    initial_weight: float = Field(5, ge=0, le=1000)
    boundary_weight: float = Field(5, ge=0, le=1000)
    data_weight: float = Field(0, ge=0, le=1000)

    @model_validator(mode="after")
    def cost_limit(self):
        if self.epochs * self.collocation > 2_000_000:
            raise ValueError("Training cost exceeds 2 million collocation evaluations")
        return self


class Config(BaseModel):
    blade: Blade = Field(default_factory=Blade)
    pinn: Pinn = Field(default_factory=Pinn)


class ProjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=90)


class ProjectPatch(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=90)
    archived: bool | None = None


class MaterialIn(BaseModel):
    name: str = Field(min_length=1, max_length=90)
    density: float = Field(gt=0, le=30000)
    conductivity: float = Field(gt=0, le=1000)
    specific_heat: float = Field(gt=0, le=10000)


class RunIn(BaseModel):
    kind: Literal["benchmark_train", "blade_simulation", "blade_train", "benchmark_inference", "blade_inference"]
    config: Config = Field(default_factory=Config)
    checkpoint_run_id: str | None = None
    dataset_id: str | None = None
