"""VOYAGE ORBIT: the travel-intelligence layer behind VOYAGE.

ORBIT is deliberately independent of the planner. Nothing in here imports
app.main or app.services.planner; the planner (or any other consumer) calls
ORBIT through explicit interfaces.
"""
