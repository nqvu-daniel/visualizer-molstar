from abc import ABC, abstractmethod

class BasePredictor(ABC):
    @abstractmethod
    def predict(self, pdb_data, chain=None):
        """
        Returns dict with 'pockets' list, each pocket has:
        - probability: float (0-1)
        - residues: VMD selection string
        """
        pass